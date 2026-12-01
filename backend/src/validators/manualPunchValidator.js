import { z } from "zod";

/**
 * Schema for creating a manual punch request
 */
export const manualPunchRequestSchema = z.object({
  body: z.object({
    punchType: z.enum(
      ["ENTRY", "BREAK_START", "BREAK_END", "EXIT"],
      {
        errorMap: () => ({
          message:
            "Tipo de batida inválido. Use: ENTRY, BREAK_START, BREAK_END, EXIT",
        }),
      }
    ),

    reason: z
      .string()
      .min(5, "Motivo deve ter pelo menos 5 caracteres")
      .max(500, "Motivo deve ter no máximo 500 caracteres"),

    geolocation: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracy: z.number().positive().optional(),
      })
      .optional(),

    deviceInfo: z
      .object({
        platform: z.string().optional(),
        browser: z.string().optional(),
        userAgent: z.string().optional(),
      })
      .optional(),
  }),
});

/**
 * Schema for reviewing a manual punch request (admin)
 */
export const reviewManualPunchSchema = z.object({
  params: z.object({
    id: z
      .string()
      .regex(/^\d+$/, "ID deve ser um número")
      .transform(Number),
  }),

  body: z.object({
    action: z.enum(["APPROVE", "REJECT"], {
      errorMap: () => ({
        message: "Ação inválida. Use: APPROVE ou REJECT",
      }),
    }),

    adminNote: z
      .string()
      .max(1000, "Nota do admin deve ter no máximo 1000 caracteres")
      .optional(),
  }),
});

/**
 * Schema for listing manual punch requests
 */
export const listManualPunchRequestsSchema = z.object({
  query: z.object({
    page: z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .default("1"),

    limit: z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .default("20"),

    status: z
      .enum(["PENDING", "APPROVED", "REJECTED"])
      .optional(),

    employeeId: z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .optional(),

    punchType: z
      .enum(["ENTRY", "BREAK_START", "BREAK_END", "EXIT"])
      .optional(),

    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  }),
});

export default {
  manualPunchRequestSchema,
  reviewManualPunchSchema,
  listManualPunchRequestsSchema,
};