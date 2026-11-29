import {
  enrollBiometric,
  getBiometricStatus,
  disableBiometric,
  deleteBiometric,
  initiateVerification,
  completeVerification,
  getVerificationAttempts,
} from "../services/biometricService.js";
import { asyncHandler } from "../utils/AppError.js";

/**
 * POST /api/biometrics/enroll
 * Enroll a new biometric profile for the authenticated employee
 */
export const enroll = asyncHandler(async (req, res) => {
  const { faceDescriptor, quality, deviceInfo } = req.body;
  const companyId = req.user.companyId;
  const employeeId = req.employee.id; // Set by auth middleware

  const result = await enrollBiometric(companyId, employeeId, faceDescriptor, quality, {
    ...deviceInfo,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  });

  res.status(201).json({
    success: true,
    data: result,
    message: "Perfil biométrico cadastrado com sucesso",
  });
});

/**
 * GET /api/biometrics/status
 * Get the biometric profile status for the authenticated employee
 */
export const getStatus = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const employeeId = req.employee.id;

  const status = await getBiometricStatus(companyId, employeeId);

  res.json({
    success: true,
    data: status,
  });
});

/**
 * DELETE /api/biometrics/profile
 * Disable/delete the biometric profile (LGPD - right to be forgotten)
 */
export const deleteProfile = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const companyId = req.user.companyId;
  const employeeId = req.employee.id;
  const userId = req.user.id;

  // Check if it's a disable or delete request
  const isDelete = req.query.delete === "true";

  if (isDelete) {
    await deleteBiometric(companyId, employeeId, userId);
    res.json({
      success: true,
      message: "Perfil biométrico excluído permanentemente (LGPD)",
    });
  } else {
    await disableBiometric(companyId, employeeId, reason, userId);
    res.json({
      success: true,
      message: "Perfil biométrico desativado",
    });
  }
});

/**
 * POST /api/biometrics/verify/initiate
 * Initiate a face verification challenge for punch registration
 */
export const initiateVerify = asyncHandler(async (req, res) => {
  const { punchType, geolocation, deviceInfo } = req.body;
  const companyId = req.user.companyId;
  const employeeId = req.employee.id;

  const result = await initiateVerification(companyId, employeeId, punchType, geolocation, {
    ...deviceInfo,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  });

  res.json({
    success: true,
    data: result,
  });
});

/**
 * POST /api/biometrics/verify/complete
 * Complete a face verification with liveness challenge response
 */
export const completeVerify = asyncHandler(async (req, res) => {
  const { challengeId, faceDescriptor, livenessResponse, geolocation, deviceInfo } = req.body;
  const companyId = req.user.companyId;
  const employeeId = req.employee.id;

  const result = await completeVerification(
    companyId,
    employeeId,
    challengeId,
    faceDescriptor,
    livenessResponse,
    geolocation,
    {
      ...deviceInfo,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    }
  );

  const statusCode = result.success ? 200 : 401;
  res.status(statusCode).json({
    success: result.success,
    data: result,
    message: result.message,
  });
});

/**
 * GET /api/biometrics/attempts
 * Get face verification attempts (admin or own)
 */
export const getAttempts = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const isAdmin = req.user.role === "ADMIN";

  // If not admin, only show own attempts
  const employeeId = isAdmin ? req.query.employeeId : req.employee.id;

  const filters = {
    page: parseInt(req.query.page) || 1,
    limit: parseInt(req.query.limit) || 20,
    status: req.query.status,
    employeeId: employeeId ? parseInt(employeeId) : undefined,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  };

  const result = await getVerificationAttempts(companyId, filters);

  res.json({
    success: true,
    data: result.data,
    pagination: result.pagination,
  });
});

export default {
  enroll,
  getStatus,
  deleteProfile,
  initiateVerify,
  completeVerify,
  getAttempts,
};