import type { z } from 'zod';
import type { signInBody } from '../schemas/auth.schema.js';

export type SignInInput = z.infer<typeof signInBody>;

// The user as the API returns it (sign-in now, GET /auth/me later).
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  timeZone: string;
}

export interface SignInResult {
  token: string;
  user: AuthUser;
}

// What the access token says: who, and which token_version it was issued for (T009).
export interface TokenClaims {
  userId: string;
  tokenVersion: number;
}
