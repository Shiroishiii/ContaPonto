import { ZodError } from "zod";
import { AppError } from "../utils/AppError.js";

/**
 * Middleware to validate request body against a Zod schema
 * @param {z.ZodSchema} schema - Zod schema to validate against
 */
export function validate(schema) {
  return (req, res, next) => {
    try {
      const validated = schema.parse(req.body);
      req.body = validated; // Replace with validated/transformed data
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const messages = error.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message,
        }));

        const err = new AppError("Dados de entrada inválidos", 400, "VALIDATION_ERROR", messages);
        return next(err);
      }
      next(error);
    }
  };
}

/**
 * Middleware to validate query parameters against a Zod schema
 * @param {z.ZodSchema} schema - Zod schema to validate against
 */
export function validateQuery(schema) {
  return (req, res, next) => {
    try {
      const validated = schema.parse(req.query);
      req.query = validated;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const messages = error.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message,
        }));

        const err = new AppError("Parâmetros de consulta inválidos", 400, "VALIDATION_ERROR", messages);
        return next(err);
      }
      next(error);
    }
  };
}

/**
 * Middleware to validate route parameters against a Zod schema
 * @param {z.ZodSchema} schema - Zod schema to validate against
 */
export function validateParams(schema) {
  return (req, res, next) => {
    try {
      const validated = schema.parse(req.params);
      req.params = validated;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const messages = error.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message,
        }));

        const err = new AppError("Parâmetros de rota inválidos", 400, "VALIDATION_ERROR", messages);
        return next(err);
      }
      next(error);
    }
  };
}