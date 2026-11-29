import { Router } from "express";
import { z } from "zod";

import {
  authenticate,
  authorizeRoles
} from "../middlewares/authMiddleware.js";

import {
  requestManualPunch,
  listManualPunches,
  getPendingCountController,
  getManualPunch,
  reviewManualPunch,
} from "../controllers/manualPunchController.js";

import {
  manualPunchRequestSchema,
  reviewManualPunchSchema,
  listManualPunchRequestsSchema,
} from "../validators/manualPunchValidator.js";

import { validate, validateQuery, validateParams } from "../middlewares/validate.js";

const router = Router();

router.use(authenticate);

// Employee endpoints
router.post(
  "/",
  authorizeRoles("EMPLOYEE"),
  validate(manualPunchRequestSchema),
  requestManualPunch
);

router.get(
  "/pending-count",
  authorizeRoles("EMPLOYEE"),
  getPendingCountController
);

router.get(
  "/",
  authorizeRoles("EMPLOYEE", "ADMIN"),
  validateQuery(listManualPunchRequestsSchema),
  listManualPunches
);

router.get(
  "/:id",
  authorizeRoles("EMPLOYEE", "ADMIN"),
  validateParams(z => z.object({ id: z.string().regex(/^\d+$/) })),
  getManualPunch
);

// Admin endpoints
router.patch(
  "/:id/review",
  authorizeRoles("ADMIN"),
  validateParams(z => z.object({ id: z.string().regex(/^\d+$/) })),
  validate(reviewManualPunchSchema),
  reviewManualPunch
);

export default router;