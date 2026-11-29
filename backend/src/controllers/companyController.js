import {
  getCompanyGeolocation,
  updateCompanyGeolocation,
  validateUserLocation,
} from "../services/companyService.js";
import { asyncHandler } from "../utils/AppError.js";

/**
 * GET /api/company/geolocation
 * Get company geolocation settings (admin only)
 */
export const getGeolocation = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;

  const settings = await getCompanyGeolocation(companyId);

  res.json({
    success: true,
    data: settings,
  });
});

/**
 * PUT /api/company/geolocation
 * Update company geolocation settings (admin only)
 */
export const updateGeolocation = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const userId = req.user.id;
  const { latitude, longitude, radiusMeters } = req.body;

  const settings = await updateCompanyGeolocation(companyId, { latitude, longitude, radiusMeters }, userId);

  res.json({
    success: true,
    data: settings,
    message: "Configurações de geolocalização atualizadas com sucesso",
  });
});

/**
 * POST /api/company/geolocation/validate
 * Validate if a user location is within company radius
 */
export const validateLocation = asyncHandler(async (req, res) => {
  const companyId = req.user.companyId;
  const { latitude, longitude } = req.body;

  const result = await validateUserLocation(companyId, latitude, longitude);

  res.json({
    success: true,
    data: result,
  });
});

export default {
  getGeolocation,
  updateGeolocation,
  validateLocation,
};