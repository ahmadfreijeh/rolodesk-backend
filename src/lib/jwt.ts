import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import type { TokenClaims } from '../types/auth.types.js';

// HS256 only, fixed 7 days, claims sub and ver (T009).
const ALGORITHM = 'HS256';
const EXPIRES_IN = '7d';
// users.id is a UUID; anything else would make Prisma throw instead of a 401.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sign({ userId, tokenVersion }: TokenClaims): string {
  return jwt.sign({ ver: tokenVersion }, config.JWT_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: EXPIRES_IN,
    subject: userId,
  });
}

// Throws (from jsonwebtoken) if the token is bad, expired or not HS256.
export function verify(token: string): TokenClaims {
  const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: [ALGORITHM] });
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    !UUID.test(payload.sub) ||
    typeof payload.ver !== 'number'
  ) {
    throw new jwt.JsonWebTokenError('Token has no valid sub or ver');
  }
  return { userId: payload.sub, tokenVersion: payload.ver };
}

// True for an error verify throws. A payload that isn't JSON gives a SyntaxError.
export function isTokenError(err: unknown): boolean {
  return err instanceof jwt.JsonWebTokenError || err instanceof SyntaxError;
}
