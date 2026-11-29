import prisma from "../config/database.js";
import {
  encryptTemplate,
  decryptTemplate,
  compareDescriptors,
  validateEnrollmentQuality,
  generateLivenessChallenge,
  validateLivenessChallenge,
  validateGeolocation,
  getConfig,
} from "./faceRecognitionService.js";
import { AppError } from "../utils/AppError.js";

/**
 * Creates or updates a biometric profile for an employee
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @param {Array} faceDescriptor - 128-dim face descriptor
 * @param {Object} quality - Quality metrics
 * @param {Object} deviceInfo - Device information
 * @returns {Object} Created/updated biometric profile
 */
export async function enrollBiometric(companyId, employeeId, faceDescriptor, quality, deviceInfo = {}) {
  // Check if employee belongs to company
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId },
    select: { id: true, fullName: true },
  });

  if (!employee) {
    throw new AppError("Funcionário não encontrado", 404, "EMPLOYEE_NOT_FOUND");
  }

  // Validate enrollment quality
  const qualityCheck = validateEnrollmentQuality({ ...quality, faceDescriptor });
  if (!qualityCheck.passed) {
    throw new AppError(qualityCheck.message, 400, "INSUFFICIENT_QUALITY", { quality: qualityCheck });
  }

  // Check if profile already exists
  const existingProfile = await prisma.biometricProfile.findUnique({
    where: { employeeId },
  });

  // Encrypt the template
  const encryptedTemplate = encryptTemplate({
    descriptor: faceDescriptor,
    enrolledAt: new Date().toISOString(),
    version: 1,
  });

  let profile;
  if (existingProfile) {
    // Update existing profile
    profile = await prisma.biometricProfile.update({
      where: { employeeId },
      data: {
        encryptedTemplate,
        status: "ACTIVE",
        enrolledAt: new Date(),
        lastVerifiedAt: null,
        disabledAt: null,
        disabledReason: null,
      },
    });
  } else {
    // Create new profile
    profile = await prisma.biometricProfile.create({
      data: {
        companyId,
        employeeId,
        encryptedTemplate,
        status: "ACTIVE",
        enrolledAt: new Date(),
      },
    });
  }

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId: employeeId, // Could be the employee's userId if available
      action: existingProfile ? "BIOMETRIC_UPDATED" : "BIOMETRIC_ENROLLED",
      entity: "BiometricProfile",
      entityId: String(profile.id),
      details: {
        employeeId,
        employeeName: employee.fullName,
        qualityScore: qualityCheck.qualityScore,
        deviceInfo,
      },
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.userAgent,
    },
  });

  return {
    id: profile.id,
    employeeId: profile.employeeId,
    status: profile.status,
    enrolledAt: profile.enrolledAt,
    qualityScore: qualityCheck.qualityScore,
  };
}

/**
 * Gets the biometric profile status for an employee
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @returns {Object} Biometric profile status
 */
export async function getBiometricStatus(companyId, employeeId) {
  const profile = await prisma.biometricProfile.findFirst({
    where: { employeeId, companyId },
    select: {
      id: true,
      status: true,
      enrolledAt: true,
      lastVerifiedAt: true,
      disabledAt: true,
      disabledReason: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!profile) {
    return {
      status: "NOT_REGISTERED",
      enrolledAt: null,
      lastVerifiedAt: null,
    };
  }

  return profile;
}

/**
 * Disables a biometric profile
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @param {String} reason - Reason for disabling
 * @param {Number} userId - User ID performing the action (admin)
 * @returns {Object} Updated profile
 */
export async function disableBiometric(companyId, employeeId, reason, userId) {
  const profile = await prisma.biometricProfile.findFirst({
    where: { employeeId, companyId },
  });

  if (!profile) {
    throw new AppError("Perfil biométrico não encontrado", 404, "PROFILE_NOT_FOUND");
  }

  if (profile.status === "DISABLED") {
    throw new AppError("Perfil biométrico já está desativado", 400, "ALREADY_DISABLED");
  }

  const updated = await prisma.biometricProfile.update({
    where: { employeeId },
    data: {
      status: "DISABLED",
      disabledAt: new Date(),
      disabledReason: reason,
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId,
      action: "BIOMETRIC_DISABLED",
      entity: "BiometricProfile",
      entityId: String(updated.id),
      details: {
        employeeId,
        reason,
      },
    },
  });

  return updated;
}

/**
 * Deletes a biometric profile (LGPD - right to be forgotten)
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @param {Number} userId - User ID performing the action
 * @returns {Boolean} Success
 */
export async function deleteBiometric(companyId, employeeId, userId) {
  const profile = await prisma.biometricProfile.findFirst({
    where: { employeeId, companyId },
  });

  if (!profile) {
    throw new AppError("Perfil biométrico não encontrado", 404, "PROFILE_NOT_FOUND");
  }

  // Delete profile and related verification attempts
  await prisma.$transaction([
    prisma.faceVerificationAttempt.deleteMany({
      where: { employeeId, companyId },
    }),
    prisma.biometricProfile.delete({
      where: { employeeId },
    }),
  ]);

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId,
      action: "BIOMETRIC_DELETED",
      entity: "BiometricProfile",
      entityId: String(profile.id),
      details: {
        employeeId,
      },
    },
  });

  return true;
}

/**
 * Initiates a face verification challenge
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @param {String} punchType - Type of punch
 * @param {Object} geolocation - User geolocation
 * @param {Object} deviceInfo - Device information
 * @returns {Object} Challenge data
 */
export async function initiateVerification(companyId, employeeId, punchType, geolocation, deviceInfo = {}) {
  // Check biometric profile exists and is active
  const profile = await prisma.biometricProfile.findFirst({
    where: { employeeId, companyId },
  });

  if (!profile) {
    throw new AppError("Perfil biométrico não cadastrado", 404, "NO_BIOMETRIC_PROFILE");
  }

  if (profile.status !== "ACTIVE") {
    throw new AppError("Perfil biométrico desativado ou pendente", 400, "BIOMETRIC_DISABLED");
  }

  // Check company geolocation settings
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { latitude: true, longitude: true, radiusMeters: true },
  });

  let geoValidation = { valid: true };
  if (company?.latitude && company?.longitude && geolocation) {
    geoValidation = validateGeolocation(
      geolocation.latitude,
      geolocation.longitude,
      company.latitude,
      company.longitude,
      company.radiusMeters || 100
    );

    if (!geoValidation.valid) {
      // Still allow verification but record the geolocation failure
      console.warn(`Geolocation validation failed: ${geoValidation.message}`);
    }
  }

  // Generate liveness challenge
  const challenge = generateLivenessChallenge();

  // Create verification attempt record
  const attempt = await prisma.faceVerificationAttempt.create({
    data: {
      companyId,
      employeeId,
      challengeId: challenge.challengeId,
      status: "PENDING",
      livenessResult: "NOT_ATTEMPTED",
      deviceInfo,
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.userAgent,
      expiresAt: challenge.expiresAt,
    },
  });

  return {
    attemptId: attempt.id,
    challengeId: challenge.challengeId,
    challengeType: challenge.type,
    instruction: challenge.instruction,
    expiresAt: challenge.expiresAt,
    geolocationValidation: geoValidation,
    profileStatus: profile.status,
  };
}

/**
 * Completes a face verification with liveness challenge response
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @param {String} challengeId - Challenge ID
 * @param {Array} faceDescriptor - Captured face descriptor
 * @param {Object} livenessResponse - Liveness challenge response
 * @param {Object} geolocation - Geolocation at verification time
 * @param {Object} deviceInfo - Device information
 * @returns {Object} Verification result
 */
export async function completeVerification(
  companyId,
  employeeId,
  challengeId,
  faceDescriptor,
  livenessResponse,
  geolocation,
  deviceInfo = {}
) {
  // Find the verification attempt
  const attempt = await prisma.faceVerificationAttempt.findFirst({
    where: { challengeId, companyId, employeeId },
  });

  if (!attempt) {
    throw new AppError("Desafio de verificação não encontrado", 404, "CHALLENGE_NOT_FOUND");
  }

  if (attempt.status !== "PENDING") {
    throw new AppError("Desafio já foi processado", 400, "CHALLENGE_ALREADY_PROCESSED");
  }

  if (new Date() > attempt.expiresAt) {
    await prisma.faceVerificationAttempt.update({
      where: { id: attempt.id },
      data: { status: "EXPIRED" },
    });
    throw new AppError("Desafio de vivacidade expirou", 400, "CHALLENGE_EXPIRED");
  }

  // Get stored biometric template
  const profile = await prisma.biometricProfile.findUnique({
    where: { employeeId },
  });

  if (!profile) {
    throw new AppError("Perfil biométrico não encontrado", 404, "PROFILE_NOT_FOUND");
  }

  // Decrypt stored template
  const storedTemplate = decryptTemplate(profile.encryptedTemplate);
  const storedDescriptor = storedTemplate.descriptor;

  // Compare descriptors
  const similarityScore = compareDescriptors(storedDescriptor, faceDescriptor);
  const config = getConfig();
  const faceMatch = similarityScore >= config.similarityThreshold;

  // Validate liveness if provided
  let livenessResult = { passed: false, confidence: 0, reason: "NOT_ATTEMPTED" };
  if (livenessResponse) {
    const challenge = {
      type: livenessResponse.type,
      expiresAt: attempt.expiresAt,
    };
    livenessResult = validateLivenessChallenge(challenge, livenessResponse);
  }

  // Determine overall status
  const overallPassed = faceMatch && livenessResult.passed;
  const status = overallPassed ? "APPROVED" : "REJECTED";

  // Update attempt record
  const updatedAttempt = await prisma.faceVerificationAttempt.update({
    where: { id: attempt.id },
    data: {
      status,
      similarityScore,
      livenessResult: livenessResult.passed ? "PASSED" : "FAILED",
      livenessDetails: livenessResponse ? { ...livenessResponse, ...livenessResult } : null,
      completedAt: new Date(),
    },
  });

  // Update profile last verified
  if (overallPassed) {
    await prisma.biometricProfile.update({
      where: { employeeId },
      data: { lastVerifiedAt: new Date() },
    });
  }

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId: employeeId,
      action: overallPassed ? "FACE_VERIFICATION_SUCCESS" : "FACE_VERIFICATION_FAILED",
      entity: "FaceVerificationAttempt",
      entityId: String(updatedAttempt.id),
      details: {
        employeeId,
        punchType: attempt.punchType,
        similarityScore,
        livenessResult: livenessResult.reason,
        faceMatch,
        geolocation,
        deviceInfo,
      },
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.userAgent,
    },
  });

  return {
    success: overallPassed,
    attemptId: updatedAttempt.id,
    similarityScore,
    livenessResult: livenessResult.reason,
    livenessConfidence: livenessResult.confidence,
    faceMatch,
    message: overallPassed
      ? "Verificação facial concluída com sucesso"
      : !faceMatch
      ? "Rosto não reconhecido. Tente novamente ou solicite registro manual."
      : "Vivacidade não confirmada. Certifique-se de seguir a instrução do desafio.",
  };
}

/**
 * Gets verification attempts for an employee (or all for admin)
 * @param {Number} companyId - Company ID
 * @param {Object} filters - Filter options
 * @returns {Object} Paginated attempts
 */
export async function getVerificationAttempts(companyId, filters = {}) {
  const {
    page = 1,
    limit = 20,
    status,
    employeeId,
    startDate,
    endDate,
  } = filters;

  const where = { companyId };
  if (status) where.status = status;
  if (employeeId) where.employeeId = employeeId;
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const [attempts, total] = await Promise.all([
    prisma.faceVerificationAttempt.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        employee: {
          select: { id: true, fullName: true, employeeCode: true },
        },
      },
    }),
    prisma.faceVerificationAttempt.count({ where }),
  ]);

  return {
    data: attempts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Checks if an employee has an active biometric profile
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @returns {Object} Biometric status info
 */
export async function checkBiometricForPunch(companyId, employeeId) {
  const profile = await prisma.biometricProfile.findFirst({
    where: { employeeId, companyId },
    select: { id: true, status: true, lastVerifiedAt: true },
  });

  if (!profile) {
    return {
      hasBiometric: false,
      status: "NOT_REGISTERED",
      requiresBiometric: false,
    };
  }

  return {
    hasBiometric: true,
    status: profile.status,
    lastVerifiedAt: profile.lastVerifiedAt,
    requiresBiometric: profile.status === "ACTIVE",
  };
}

export default {
  enrollBiometric,
  getBiometricStatus,
  disableBiometric,
  deleteBiometric,
  initiateVerification,
  completeVerification,
  getVerificationAttempts,
  checkBiometricForPunch,
};