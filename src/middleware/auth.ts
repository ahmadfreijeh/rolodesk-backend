import type { NextFunction, Request, Response } from 'express';
import { Unauthorized } from '../errors/index.js';
import { authenticate } from '../services/auth.service.js';

// `Bearer <token>`; the scheme name is case-insensitive (RFC 7235).
const BEARER = /^Bearer (\S+)$/i;

// Reads `Authorization: Bearer <token>` and puts the current user on the request.
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.match(BEARER)?.[1];
  if (!token) {
    throw new Unauthorized();
  }
  req.user = await authenticate(token);
  next();
}
