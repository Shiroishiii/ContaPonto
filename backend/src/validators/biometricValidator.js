import { z } from "zod";

/**
 * Schema for biometric enrollment
 * Expects a face descriptor (128-dim Float32Array serialized as array) and quality metrics
 */
export const enrollBiometricSchema = z.object({
  // Face descriptor from face-api.js (128 dimensions)
  faceDescriptor: z
    .array(z.number().finite())
    .length(128, "Descritor facial deve ter 128 dimensões"),

  // Quality metrics from client-side detection
  quality: z.object({
    score: z.number().min(0).max(1),
    confidence: z.number().min(0).max(1).optional(),

    pose: z
      .object({
        yaw: z.number().optional(),
        pitch: z.number().optional(),
        roll: z.number().optional(),
      })
      .optional(),

    illumination: z.number().min(0).max(1).optional(),
    sharpness: z.number().min(0).max(1).optional(),
    occlusion: z.boolean().optional(),
    eyesOpen: z.boolean().optional(),
  }),

  // Device information for audit
  deviceInfo: z
    .object({
      userAgent: z.string().optional(),
      platform: z.string().optional(),
      screenResolution: z.string().optional(),
    })
    .optional(),
});

/**
 * Schema for initiating face verification (punch registration)
 */
export const initiateVerificationSchema = z.object({
  // The punch type being registered
  punchType: z.enum(["ENTRY", "BREAK_START", "BREAK_END", "EXIT"]),

  // Optional geolocation
  geolocation: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().positive().optional(),
      timestamp: z.number().optional(),
    })
    .optional(),

  // Device information
  deviceInfo: z
    .object({
      userAgent: z.string().optional(),
      platform: z.string().optional(),
      screenResolution: z.string().optional(),
    })
    .optional(),
});

/**
 * Schema for completing face verification with liveness challenge response
 */
export const completeVerificationSchema = z.object({
  // Challenge ID from initiation
  challengeId: z
    .string()
    .min(32, "Challenge ID inválido")
    .max(64),

  // Face descriptor captured during verification
  faceDescriptor: z
    .array(z.number().finite())
    .length(128, "Descritor facial deve ter 128 dimensões"),

  // Liveness challenge response (video frames or landmark data)
  livenessResponse: z
    .object({
      type: z.enum([
        "blink",
        "turn_left",
        "turn_right",
        "smile",
        "nod",
      ]),

      // Landmarks over time or video frames
      landmarks: z
        .array(z.array(z.array(z.number())))
        .optional(),

      // Or base64 encoded video frames
      frames: z.array(z.string()).optional(),

      // Timestamps for each frame
      timestamps: z.array(z.number()).optional(),
    })
    .optional(),

  // Geolocation at time of verification
  geolocation: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().positive().optional(),
      timestamp: z.number().optional(),
    })
    .optional(),

  // Device information
  deviceInfo: z
    .object({
      userAgent: z.string().optional(),
      platform: z.string().optional(),
      screenResolution: z.string().optional(),
    })
    .optional(),
});

/**
 * Schema for biometric status query
 */
export const biometricStatusSchema = z.object({
  // Employee ID (optional - defaults to authenticated employee)
  employeeId: z.coerce.number().int().positive().optional(),
});

/**
 * Schema for disabling/deleting biometric profile
 */
export const disableBiometricSchema = z.object({
  // Reason for disabling
  reason: z
    .string()
    .trim()
    .min(5, "Informe o motivo da desativação")
    .max(500, "Motivo muito longo"),
});

/**
 * Schema for manual punch request
 */
export const manualPunchRequestSchema = z.object({
  // Type of punch being requested
  punchType: z.enum(["ENTRY", "BREAK_START", "BREAK_END", "EXIT"]),

  // Requested timestamp (ISO string or timestamp)
  requestedAt: z
    .union([
      z.string().datetime({ offset: true }),
      z.number().int().positive(),
    ])
    .transform((val) =>
      typeof val === "string" ? new Date(val) : new Date(val)
    ),

  // Reason for manual request
  reason: z.enum([
    "FACE_NOT_RECOGNIZED",
    "LOW_CONFIDENCE",
    "LIVENESS_FAILED",
    "CAMERA_UNAVAILABLE",
    "CAPTURE_FAILED",
    "GEOLOCATION_UNAVAILABLE",
    "OUTSIDE_RADIUS",
    "NO_BIOMETRIC_PROFILE",
    "BIOMETRIC_DISABLED",
    "SERVICE_UNAVAILABLE",
    "GEOLOCATION_FAILED",
  ]),

  // Optional description
  description: z
    .string()
    .trim()
    .max(1000, "Descrição muito longa")
    .optional(),

  // Geolocation at time of request
  geolocation: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().positive().optional(),
      timestamp: z.number().optional(),
    })
    .optional(),
});

/**
 * Schema for admin review of manual punch request
 */
export const reviewManualPunchSchema = z.object({
  // Decision
  action: z.enum(["APPROVE", "REJECT"]),

  // Reviewer note
  reviewerNote: z
    .string()
    .trim()
    .min(5, "Informe a justificativa da análise")
    .max(1000, "Justificativa muito longa"),

  // Adjusted time (only for APPROVE)
  adjustedAt: z
    .union([
      z.string().datetime({ offset: true }),
      z.number().int().positive(),
    ])
    .transform((val) =>
      typeof val === "string" ? new Date(val) : new Date(val)
    )
    .optional(),
});

/**
 * Schema for querying manual punch requests (admin)
 */
export const listManualPunchRequestsSchema = z.object({
  // Pagination
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),

  // Filters
  status: z
    .enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"])
    .optional(),

  employeeId: z.coerce.number().int().positive().optional(),
  punchType: z.enum(["ENTRY", "BREAK_START", "BREAK_END", "EXIT"]).optional(),
  startDate: z.string().datetime({ offset: true }).optional(),
  endDate: z.string().datetime({ offset: true }).optional(),
});

/**
 * Schema for querying face verification attempts (admin/audit)
 */
export const listVerificationAttemptsSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),

  status: z
    .enum(["PENDING", "APPROVED", "REJECTED", "EXPIRED"])
    .optional(),

  employeeId: z.coerce.number().int().positive().optional(),
  startDate: z.string().datetime({ offset: true }).optional(),
  endDate: z.string().datetime({ offset: true }).optional(),
});