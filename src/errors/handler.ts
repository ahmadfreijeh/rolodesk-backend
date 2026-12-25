import type { NextFunction, Request, Response } from 'express';
import { AppError, NotFound, ValidationError } from './app-error.js';

export function notFoundHandler(req: Request): never {
  throw new NotFound(`No route for ${req.method} ${req.path}`);
}

const BODY_PARSE_MESSAGES: Record<string, string> = {
  'entity.parse.failed': 'Invalid JSON',
  'entity.too.large': 'Body too large',
};

// express.json() errors carry a `type`; turn them into a 400 instead of a 500.
function bodyParseError(err: unknown): ValidationError | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  const message = typeof err.type === 'string' ? BODY_PARSE_MESSAGES[err.type] : undefined;
  return message ? new ValidationError([], message) : undefined;
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const requestId = String(req.id);

  const parseError = bodyParseError(err);
  if (parseError) {
    err = parseError;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        requestId,
        ...(err instanceof ValidationError && { issues: err.issues }),
      },
    });
    return;
  }

  // pino-http logs res.err, with its stack, on the request's log line.
  res.err = err instanceof Error ? err : new Error(String(err));
  res.status(500).json({
    error: { code: 'InternalError', message: 'Something went wrong', requestId },
  });
}
