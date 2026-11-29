import prisma from "../config/database.js";
import { validateGeolocation } from "./faceRecognitionService.js";
import { AppError } from "../utils/AppError.js";

/**
 * Gets company geolocation settings
 * @param {Number} companyId - Company ID
 * @returns {Object} Company geolocation settings
 */
export async function getCompanyGeolocation(companyId) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      latitude: true,
      longitude: true,
      radiusMeters: true,
      timezone: true,
    },
  });

  if (!company) {
    throw new AppError("Empresa não encontrada", 404, "COMPANY_NOT_FOUND");
  }

  return {
    id: company.id,
    name: company.name,
    latitude: company.latitude,
    longitude: company.longitude,
    radiusMeters: company.radiusMeters || 100,
    timezone: company.timezone,
    hasGeolocation: company.latitude !== null && company.longitude !== null,
  };
}

/**
 * Updates company geolocation settings
 * @param {Number} companyId - Company ID
 * @param {Object} data - Geolocation data
 * @param {Number} userId - User ID performing the action
 * @returns {Object} Updated company
 */
export async function updateCompanyGeolocation(companyId, data, userId) {
  const { latitude, longitude, radiusMeters } = data;

  // Validate coordinates if provided
  if (latitude !== undefined && (latitude < -90 || latitude > 90)) {
    throw new AppError("Latitude deve estar entre -90 e 90", 400, "INVALID_LATITUDE");
  }
  if (longitude !== undefined && (longitude < -180 || longitude > 180)) {
    throw new AppError("Longitude deve estar entre -180 e 180", 400, "INVALID_LONGITUDE");
  }
  if (radiusMeters !== undefined && (radiusMeters < 10 || radiusMeters > 5000)) {
    throw new AppError("Raio deve estar entre 10 e 5000 metros", 400, "INVALID_RADIUS");
  }

  // If latitude or longitude is provided, both must be provided
  if ((latitude !== undefined && longitude === undefined) ||
      (latitude === undefined && longitude !== undefined)) {
    throw new AppError("Latitude e longitude devem ser fornecidas juntas", 400, "MISSING_COORDINATES");
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true },
  });

  if (!company) {
    throw new AppError("Empresa não encontrada", 404, "COMPANY_NOT_FOUND");
  }

  const updated = await prisma.company.update({
    where: { id: companyId },
    data: {
      latitude: latitude ?? null,
      longitude: longitude ?? null,
      radiusMeters: radiusMeters ?? 100,
    },
    select: {
      id: true,
      name: true,
      latitude: true,
      longitude: true,
      radiusMeters: true,
      timezone: true,
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      companyId,
      userId,
      action: "COMPANY_GEOLOCATION_UPDATED",
      entity: "Company",
      entityId: String(companyId),
      details: {
        companyName: company.name,
        latitude: updated.latitude,
        longitude: updated.longitude,
        radiusMeters: updated.radiusMeters,
      },
    },
  });

  return {
    ...updated,
    hasGeolocation: updated.latitude !== null && updated.longitude !== null,
  };
}

/**
 * Validates if a user location is within company radius
 * @param {Number} companyId - Company ID
 * @param {Number} latitude - User latitude
 * @param {Number} longitude - User longitude
 * @returns {Object} Validation result
 */
export async function validateUserLocation(companyId, latitude, longitude) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { latitude: true, longitude: true, radiusMeters: true },
  });

  if (!company) {
    throw new AppError("Empresa não encontrada", 404, "COMPANY_NOT_FOUND");
  }

  if (company.latitude === null || company.longitude === null) {
    return {
      valid: true,
      message: "Geolocalização não configurada para a empresa",
      distance: null,
      radiusMeters: company.radiusMeters || 100,
    };
  }

  const result = validateGeolocation(
    latitude,
    longitude,
    company.latitude,
    company.longitude,
    company.radiusMeters || 100
  );

  return {
    ...result,
    radiusMeters: company.radiusMeters || 100,
  };
}

export default {
  getCompanyGeolocation,
  updateCompanyGeolocation,
  validateUserLocation,
};