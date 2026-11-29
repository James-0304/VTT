export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const Errors = {
  validation: (message: string, fields?: Record<string, string>) =>
    new AppError(400, 'VALIDATION_ERROR', message, fields),
  unauthenticated: (message = 'Authentication required.') =>
    new AppError(401, 'UNAUTHENTICATED', message),
  tokenExpired: (message = 'Access token expired.') =>
    new AppError(401, 'TOKEN_EXPIRED', message),
  forbidden: (code = 'FORBIDDEN', message = 'You do not have permission to perform this action.') =>
    new AppError(403, code, message),
  notFound: (message = 'Resource not found.') =>
    new AppError(404, 'NOT_FOUND', message),
  conflict: (code: string, message: string, fields?: Record<string, string>) =>
    new AppError(409, code, message, fields),
};
