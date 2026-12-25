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
