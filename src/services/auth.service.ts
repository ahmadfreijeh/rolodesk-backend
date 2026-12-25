import { Unauthorized } from '../errors/index.js';
import { sign } from '../lib/jwt.js';
import { hash, verify } from '../lib/password.js';
import { findActiveUserByEmail } from '../repositories/users.repository.js';
import type { AuthUser, SignInInput, SignInResult } from '../types/auth.types.js';
import type { UserWithRole } from '../types/users.types.js';

const INVALID = 'Invalid email or password';

// Compared against when no user is found, so a missing email takes as long
// as a wrong password. Made once, on first use.
let dummyHash: Promise<string> | undefined;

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
    dummyHash ??= hash('no-such-user');
    await verify(password, await dummyHash);
    throw new Unauthorized(INVALID);
  }

  if (!(await verify(password, user.passwordHash))) {
    throw new Unauthorized(INVALID);
  }

  const token = sign({ userId: user.id, tokenVersion: user.tokenVersion });
  return { token, user: toAuthUser(user) };
}
