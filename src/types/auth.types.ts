import type { z } from 'zod';
import type { signInBody } from '../schemas/auth.schema.js';

export const INVALID_CREDENTIALS = 'Invalid email or password';

// Compared against when no user is found, so a missing email takes as long
// as a wrong password. A fixed cost-12 bcrypt hash of a random string that
// nobody knows, so no request pays to build it.
export const DUMMY_HASH = '$2b$12$mRRz8DJdvRz.GPYDuW0VNuS9bkeo1OsMbBZRQ3fr7sNGvFW5L20w6';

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
