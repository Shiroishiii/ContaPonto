import { Router } from "express";

import {
  authenticate,
  authorizeRoles
} from "../middlewares/authMiddleware.js";

import {
  getGeolocation,
  updateGeolocation,
  validateLocation,
} from "../controllers/companyController.js";

import {
  updateCompanyGeolocationSchema,
  validateUserLocationSchema,
} from "../validators/companyValidator.js";

import { validate } from "../middlewares/validate.js";

const router = Router();

router.use(authenticate);

// Admin endpoints for geolocation settings
router.get(
  "/geolocation",
  authorizeRoles("ADMIN"),
  getGeolocation
);

router.put(
  "/geolocation",
  authorizeRoles("ADMIN"),
  validate(updateCompanyGeolocationSchema),
  updateGeolocation
);

// Employee endpoint to validate their location
router.post(
  "/geolocation/validate",
  authorizeRoles("EMPLOYEE"),
  validate(validateUserLocationSchema),
  validateLocation
);

export default router;