import {
  createManualPunchRequest,
  getManualPunchRequests,
  getManualPunchRequestById,
  reviewManualPunchRequest,
  getPendingCount,
} from "../services/manualPunchService.js";
import { asyncHandler } from "../utils/AppError.js";

/**
 * POST /api/manual-punches
 * Create a manual punch request (employee)
 */
export const requestManualPunch = asyncHandler(async (req, res) => {
  const { punchType, reason, geolocation, deviceInfo } = req.body;
  const companyId = req.user.companyId;
  const employeeId = req.employee.id;
  const userId = req.user.id;

  const result = await createManualPunchRequest(companyId, employeeId, {
    punchType,
    reason,
    geolocation,
    deviceInfo: {
      ...deviceInfo,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    },
  });

  res.status(201).json({
    success: true,
    data: result,
    message: "Solicitação de batida manual enviada para revisão",
  });
});

/**
 * GET /api/manual-punches
 * List manual punch requests (admin sees all, employee sees own)
 */
export const listManualPunches = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const isAdmin = req.user.role === "ADMIN";

  // If not admin, only show own requests
  const employeeId = isAdmin ? req.query.employeeId : req.employee.id;

  const filters = {
    page: parseInt(req.query.page) || 1,
    limit: parseInt(req.query.limit) || 20,
    status: req.query.status,
    employeeId: employeeId ? parseInt(employeeId) : undefined,
    punchType: req.query.punchType,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  };

  const result = await getManualPunchRequests(companyId, filters);

  res.json({
    success: true,
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * GET /api/manual-punches/pending-count
 * Get count of pending manual punch requests for employee
 */
export const getPendingCountController = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const employeeId = req.employee.id;

  const count = await getPendingCount(companyId, employeeId);

  res.json({
    success: true,
    data: { count },
  });
});

/**
 * GET /api/manual-punches/:id
 * Get a single manual punch request
 */
export const getManualPunch = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const requestId = parseInt(req.params.id);
  const isAdmin = req.user.role === "ADMIN";

  const request = await getManualPunchRequestById(companyId, requestId);

  // Check if employee can access this request
  if (!isAdmin && request.employeeId !== req.employee.id) {
    return res.status(403).json({
      success: false,
      message: "Acesso negado",
    });
  }

  res.json({
    success: true,
    data: request,
  });
});

/**
 * PATCH /api/manual-punches/:id/review
 * Review a manual punch request (admin only)
 */
export const reviewManualPunch = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const requestId = parseInt(req.params.id);
  const adminId = req.user.id;
  const { action, adminNote } = req.body;

  const result = await reviewManualPunchRequest(companyId, requestId, adminId, {
    action,
    adminNote,
  });

  const message = action === "APPROVE"
    ? "Solicitação aprovada e batida registrada"
    : "Solicitação rejeitada";

  res.json({
    success: true,
    data: result,
    message,
  });
});

export default {
  requestManualPunch,
  listManualPunches,
  getPendingCountController,
  getManualPunch,
  reviewManualPunch,
};