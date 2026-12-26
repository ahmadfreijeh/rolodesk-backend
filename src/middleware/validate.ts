import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { fromZodError } from '../errors/index.js';

// Checks req.body against a Zod schema and replaces it with the clean data.
export function validateBody(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      throw fromZodError(result.error);
    }
    req.body = result.data;
    next();
  };
}

// Checks req.query against a Zod schema and puts the clean data in its place.
// Express 5 makes req.query a getter, so it is redefined rather than assigned.
export function validateQuery(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      throw fromZodError(result.error);
    }
    Object.defineProperty(req, 'query', {
      value: result.data,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    next();
  };
}

// Checks req.params against a Zod schema and replaces them with the clean data.
export function validateParams(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      throw fromZodError(result.error);
    }
    req.params = result.data as Request['params'];
    next();
  };
}
