import { Router } from "express";

import {
  authenticate,
  authorizeRoles
} from "../middlewares/authMiddleware.js";

import {
  enroll,
  getStatus,
  deleteProfile,
  initiateVerify,
  completeVerify,
  getAttempts,
} from "../controllers/biometricController.js";

import {
  enrollBiometricSchema,
  initiateVerificationSchema,
  completeVerificationSchema,
  disableBiometricSchema,
} from "../validators/biometricValidator.js";

import { validate } from "../middlewares/validate.js";

const router = Router();

router.use(authenticate);

// Employee biometric endpoints
router.post(
  "/enroll",
  authorizeRoles("EMPLOYEE"),
  validate(enrollBiometricSchema),
  enroll
);

router.get(
  "/status",
  authorizeRoles("EMPLOYEE"),
  getStatus
);

router.delete(
  "/profile",
  authorizeRoles("EMPLOYEE"),
  validate(disableBiometricSchema),
  deleteProfile
);

// Verification endpoints for punch registration
router.post(
  "/verify/initiate",
  authorizeRoles("EMPLOYEE"),
  validate(initiateVerificationSchema),
  initiateVerify
);

router.post(
  "/verify/complete",
  authorizeRoles("EMPLOYEE"),
  validate(completeVerificationSchema),
  completeVerify
);

// Admin endpoints for viewing verification attempts
router.get(
  "/attempts",
  authorizeRoles("ADMIN"),
  getAttempts
);

export default router;