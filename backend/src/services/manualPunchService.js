import prisma from "../config/database.js";
import { AppError } from "../utils/AppError.js";

/**
 * Creates a manual punch request
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @param {Object} data - Request data
 * @returns {Object} Created manual punch request
 */
export async function createManualPunchRequest(companyId, employeeId, data) {
  const { punchType, reason, geolocation, deviceInfo = {} } = data;

  // Check if employee belongs to company and is active
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId, status: "ACTIVE" },
    select: { id: true, fullName: true, employeeCode: true },
  });

  if (!employee) {
    throw new AppError("Funcionário não encontrado ou inativo", 404, "EMPLOYEE_NOT_FOUND");
  }

  // Check if there's already a pending request for the same punch type today
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const existingPending = await prisma.manualPunchRequest.findFirst({
    where: {
      employeeId,
      companyId,
      punchType,
      status: "PENDING",
      createdAt: {
        gte: today,
        lt: tomorrow,
      },
    },
  });

  if (existingPending) {
    throw new AppError(
      "Já existe uma solicitação pendente para este tipo de batida hoje",
      409,
      "DUPLICATE_PENDING_REQUEST",
      { existingRequestId: existingPending.id }
    );
  }

  // Create the request
  const request = await prisma.manualPunchRequest.create({
    data: {
      companyId,
      employeeId,
      punchType,
      reason,
      geolocation: geolocation ? { ...geolocation } : null,
      deviceInfo: { ...deviceInfo, ipAddress: deviceInfo.ipAddress, userAgent: deviceInfo.userAgent },
      status: "PENDING",
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId: employeeId,
      action: "MANUAL_PUNCH_REQUESTED",
      entity: "ManualPunchRequest",
      entityId: String(request.id),
      details: {
        employeeId,
        employeeName: employee.fullName,
        punchType,
        reason,
        geolocation,
      },
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.userAgent,
    },
  });

  return {
    id: request.id,
    employeeId: request.employeeId,
    punchType: request.punchType,
    reason: request.reason,
    status: request.status,
    createdAt: request.createdAt,
  };
}

/**
 * Gets manual punch requests with filters
 * @param {Number} companyId - Company ID
 * @param {Object} filters - Filter options
 * @returns {Object} Paginated requests
 */
export async function getManualPunchRequests(companyId, filters = {}) {
  const {
    page = 1,
    limit = 20,
    status,
    employeeId,
    punchType,
    startDate,
    endDate,
  } = filters;

  const where = { companyId };
  if (status) where.status = status;
  if (employeeId) where.employeeId = employeeId;
  if (punchType) where.punchType = punchType;
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const [requests, total] = await Promise.all([
    prisma.manualPunchRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        employee: {
          select: { id: true, fullName: true, employeeCode: true, department: true },
        },
        reviewer: {
          select: { id: true, fullName: true },
        },
      },
    }),
    prisma.manualPunchRequest.count({ where }),
  ]);

  return {
    data: requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Gets a single manual punch request by ID
 * @param {Number} companyId - Company ID
 * @param {Number} requestId - Request ID
 * @returns {Object} Manual punch request
 */
export async function getManualPunchRequestById(companyId, requestId) {
  const request = await prisma.manualPunchRequest.findFirst({
    where: { id: requestId, companyId },
    include: {
      employee: {
        select: { id: true, fullName: true, employeeCode: true, department: true, email: true },
      },
      reviewer: {
        select: { id: true, fullName: true, email: true },
      },
    },
  });

  if (!request) {
    throw new AppError("Solicitação de batida manual não encontrada", 404, "REQUEST_NOT_FOUND");
  }

  return request;
}

/**
 * Reviews (approves/rejects) a manual punch request
 * @param {Number} companyId - Company ID
 * @param {Number} requestId - Request ID
 * @param {Number} adminId - Admin user ID
 * @param {Object} data - Review data
 * @returns {Object} Updated request
 */
export async function reviewManualPunchRequest(companyId, requestId, adminId, data) {
  const { action, adminNote } = data;

  const request = await prisma.manualPunchRequest.findFirst({
    where: { id: requestId, companyId },
    include: {
      employee: {
        select: { id: true, fullName: true, employeeCode: true },
      },
    },
  });

  if (!request) {
    throw new AppError("Solicitação de batida manual não encontrada", 404, "REQUEST_NOT_FOUND");
  }

  if (request.status !== "PENDING") {
    throw new AppError("Esta solicitação já foi processada", 400, "ALREADY_PROCESSED");
  }

  const newStatus = action === "APPROVE" ? "APPROVED" : "REJECTED";

  const updated = await prisma.manualPunchRequest.update({
    where: { id: requestId },
    data: {
      status: newStatus,
      reviewedBy: adminId,
      reviewedAt: new Date(),
      adminNote: adminNote || null,
    },
  });

  // If approved, create the actual time record
  let timeRecord = null;
  if (action === "APPROVE") {
    timeRecord = await prisma.timeRecord.create({
      data: {
        companyId,
        employeeId: request.employeeId,
        punchType: request.punchType,
        source: "MANUAL",
        status: "VALID",
        recordedAt: new Date(), // Use current time for manual punch
        notes: `Batida manual aprovada pelo admin. Motivo original: ${request.reason}${adminNote ? `. Nota do admin: ${adminNote}` : ""}`,
      },
    });
  }

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId: adminId,
      action: action === "APPROVE" ? "MANUAL_PUNCH_APPROVED" : "MANUAL_PUNCH_REJECTED",
      entity: "ManualPunchRequest",
      entityId: String(updated.id),
      details: {
        employeeId: request.employeeId,
        employeeName: request.employee.fullName,
        punchType: request.punchType,
        reason: request.reason,
        adminNote,
        timeRecordId: timeRecord?.id,
      },
    },
  });

  return {
    ...updated,
    timeRecord: timeRecord ? { id: timeRecord.id, recordedAt: timeRecord.recordedAt } : null,
  };
}

/**
 * Gets pending manual punch requests count for an employee
 * @param {Number} companyId - Company ID
 * @param {Number} employeeId - Employee ID
 * @returns {Number} Count of pending requests
 */
export async function getPendingCount(companyId, employeeId) {
  return prisma.manualPunchRequest.count({
    where: {
      companyId,
      employeeId,
      status: "PENDING",
    },
  });
}

export default {
  createManualPunchRequest,
  getManualPunchRequests,
  getManualPunchRequestById,
  reviewManualPunchRequest,
  getPendingCount,
};