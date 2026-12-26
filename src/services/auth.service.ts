import { Unauthorized } from '../errors/index.js';
import { sign, verify as verifyToken } from '../lib/jwt.js';
import { verify } from '../lib/password.js';
import { findActiveUserByEmail, findUserByIdWithRole } from '../repositories/users.repository.js';
import type { AuthUser, SignInInput, SignInResult, TokenClaims } from '../types/auth.types.js';
import type { UserWithRole } from '../types/users.types.js';

const INVALID = 'Invalid email or password';

// Compared against when no user is found, so a missing email takes as long
// as a wrong password. A fixed cost-12 bcrypt hash of a random string that
// nobody knows, so no request pays to build it.
const DUMMY_HASH = '$2b$12$mRRz8DJdvRz.GPYDuW0VNuS9bkeo1OsMbBZRQ3fr7sNGvFW5L20w6';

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

  if (!user) {
    await verify(password, DUMMY_HASH);
    throw new Unauthorized(INVALID);
  }

  if (!(await verify(password, user.passwordHash))) {
    throw new Unauthorized(INVALID);
  }

  const token = sign({ userId: user.id, tokenVersion: user.tokenVersion });
  return { token, user: toAuthUser(user) };
}

// The auth step: token in, current user and role out, loaded fresh on every
// request so role changes and deletes apply at once. The role is never read
// from the token (T009).
export async function authenticate(token: string): Promise<AuthUser> {
  let claims: TokenClaims;
  try {
    claims = verifyToken(token);
  } catch {
    throw new Unauthorized();
  }

  const user = await findUserByIdWithRole(claims.userId);
  if (!user || user.deletedAt !== null || user.tokenVersion !== claims.tokenVersion) {
    throw new Unauthorized();
  }
  return toAuthUser(user);
}
