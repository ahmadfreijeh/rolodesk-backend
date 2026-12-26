import type { NextFunction, Request, Response } from 'express';
import { saveError } from '../lib/error-log.js';
import type { ErrorLogEntry } from '../types/errors.types.js';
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

function toLogEntry(err: unknown, req: Request): ErrorLogEntry {
  const error = err instanceof Error ? err : new Error(String(err));
  return {
    requestId: String(req.id),
    method: req.method,
    url: req.originalUrl,
    status: err instanceof AppError ? err.status : 500,
    userId: req.user?.id,
    body: req.body,
    error: {
      name: error.name,
      message: error.message,
      code: 'code' in error ? error.code : undefined,
      meta: 'meta' in error ? error.meta : undefined,
      issues: err instanceof ValidationError ? err.issues : undefined,
      stack: error.stack,
    },
  };
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  // Replaced before saving: the original error holds the raw body, passwords included.
  err = bodyParseError(err) ?? err;
  void saveError(toLogEntry(err, req));

  if (res.headersSent) {
    next(err);
    return;
  }

  const requestId = String(req.id);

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
