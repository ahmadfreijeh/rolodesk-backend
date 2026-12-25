import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import type { TokenClaims } from '../types/auth.types.js';

// HS256 only, fixed 7 days, claims sub and ver (T009).
const ALGORITHM = 'HS256';
const EXPIRES_IN = '7d';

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
    typeof payload.ver !== 'number'
  ) {
    throw new jwt.JsonWebTokenError('Token is missing sub or ver');
  }
  return { userId: payload.sub, tokenVersion: payload.ver };
}
