// Domain errors. Services throw these; errorHandler maps .status/.errors to Problem Details.
export class AppError extends Error {
  constructor(status, message, { errors, cause } = {}) {
    super(message, { cause });
    this.name = new.target.name;
    this.status = status;
    if (errors) this.errors = errors;
  }
}
export class ValidationError extends AppError {
  constructor(errors) { super(422, "Validation failed", { errors }); }
}
export class NotFoundError extends AppError {
  constructor(what) { super(404, `${what} not found`); }
}
export class ConflictError extends AppError {
  constructor(message) { super(409, message); }
}
