import type { NextFunction, Request, Response } from 'express';
import { Unauthorized } from '../errors/index.js';
import { authenticate } from '../services/auth.service.js';

const BEARER = 'Bearer ';

// Reads `Authorization: Bearer <token>` and puts the current user on the request.
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith(BEARER) || header.length === BEARER.length) {
    throw new Unauthorized();
  }
  req.user = await authenticate(header.slice(BEARER.length));
  next();
}
