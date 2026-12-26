import { Unauthorized } from '../errors/index.js';
import { isTokenError, sign, verify as verifyToken } from '../lib/jwt.js';
import { verify } from '../lib/password.js';
import { findActiveUserByEmail, findUserByIdWithRole } from '../repositories/users.repository.js';
import { DUMMY_HASH, INVALID_CREDENTIALS } from '../types/auth.types.js';
import type { AuthUser, SignInInput, SignInResult } from '../types/auth.types.js';
import type { UserWithRole } from '../types/users.types.js';

export function toAuthUser(user: UserWithRole): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role.name,
    timeZone: user.timeZone,
  };
}

export async function signIn({ email, password }: SignInInput): Promise<SignInResult> {
  const user = await findActiveUserByEmail(email);
  const passwordMatches = await verify(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordMatches) {
    throw new Unauthorized(INVALID_CREDENTIALS);
  }

  const token = sign({ userId: user.id, tokenVersion: user.tokenVersion });
  return { token, user: toAuthUser(user) };
}

export async function authenticate(token: string): Promise<AuthUser> {
  try {
    const claims = verifyToken(token);
    const user = await findUserByIdWithRole(claims.userId);
    if (!user || user.deletedAt !== null || user.tokenVersion !== claims.tokenVersion) {
      throw new Unauthorized();
    }
    return toAuthUser(user);
  } catch (err) {
    // Anything else, such as a database error, must stay a 500, not a 401.
    throw isTokenError(err) ? new Unauthorized() : err;
  }
}
