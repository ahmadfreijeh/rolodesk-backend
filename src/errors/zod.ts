import type { z } from 'zod';
import { ValidationError } from './app-error.js';

export function fromZodError(error: z.ZodError): ValidationError {
  return new ValidationError(
    error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    })),
  );
}
