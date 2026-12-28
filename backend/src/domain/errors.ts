export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: unknown;
  public readonly allowHeader?: string;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: unknown = {},
    allowHeader?: string,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.allowHeader = allowHeader;
  }
}

export const Errors = {
  methodNotAllowed: (allowed: string[]) =>
    new AppError(
      405,
      'METHOD_NOT_ALLOWED',
      `Méthode HTTP non autorisée. Méthodes permises : ${allowed.join(', ')}.`,
      { allowed },
      allowed.join(', '),
    ),
  unauthorized: (code = 'UNAUTHORIZED', message = 'Authentification requise ou invalide.') =>
    new AppError(401, code, message),
  forbidden: (code = 'FORBIDDEN', message = 'Accès refusé.') =>
    new AppError(403, code, message),
  badRequest: (code = 'VALIDATION_ERROR', message = 'Requête invalide.', details: unknown = {}) =>
    new AppError(400, code, message, details),
  notFound: (code = 'NOT_FOUND', message = 'Ressource introuvable.') =>
    new AppError(404, code, message),
  conflict: (code = 'CONFLICT', message = 'Conflit métier ou unicité.') =>
    new AppError(409, code, message),
};
