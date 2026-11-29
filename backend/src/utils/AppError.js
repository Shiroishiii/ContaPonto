/**
 * Custom application error class
 */
export class AppError extends Error {
  constructor(message, status = 500, code = "INTERNAL_ERROR", details = null) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Creates an AppError from a Prisma error
 */
export function handlePrismaError(error) {
  if (error.code === "P2002") {
    const target = error.meta?.target;
    const fields = Array.isArray(target) ? target : [target];

    if (fields.includes("email")) {
      return new AppError("Email já cadastrado", 409, "EMAIL_ALREADY_EXISTS");
    }
    if (fields.includes("cnpj")) {
      return new AppError("CNPJ já cadastrado", 409, "CNPJ_ALREADY_EXISTS");
    }
    if (fields.includes("employeeCode")) {
      return new AppError("Código de funcionário já existe", 409, "EMPLOYEE_CODE_EXISTS");
    }
    if (fields.includes("cpf")) {
      return new AppError("CPF já cadastrado", 409, "CPF_ALREADY_EXISTS");
    }
    return new AppError("Erro de duplicidade", 409, "DUPLICATE_ENTRY");
  }

  if (error.code === "P2003") {
    return new AppError("Referência inválida", 400, "INVALID_REFERENCE");
  }

  if (error.code === "P2025") {
    return new AppError("Registro não encontrado", 404, "NOT_FOUND");
  }

  return new AppError("Erro no banco de dados", 500, "DATABASE_ERROR");
}

/**
 * Wraps async route handlers to catch errors
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}