import { z } from "zod";

/**
 * Schema for updating company geolocation settings
 */
export const updateCompanyGeolocationSchema = z.object({
  body: z
    .object({
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
      radiusMeters: z.number().int().min(10).max(5000).optional(),
    })
    .refine(
      (data) =>
        (data.latitude !== undefined) ===
        (data.longitude !== undefined),
      {
        message: "Latitude e longitude devem ser fornecidas juntas",
        path: ["latitude"],
      }
    ),
});

/**
 * Schema for validating user location against company geolocation
 */
export const validateUserLocationSchema = z.object({
  body: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
});

export default {
  updateCompanyGeolocationSchema,
  validateUserLocationSchema,
};