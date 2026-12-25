import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Unauthorized } from '../../src/errors/index.js';
import { hash } from '../../src/lib/password.js';
import * as password from '../../src/lib/password.js';
import { findActiveUserByEmail } from '../../src/repositories/users.repository.js';
import { signIn } from '../../src/services/auth.service.js';
import type { UserWithRole } from '../../src/types/users.types.js';

vi.mock('../../src/repositories/users.repository.js', () => ({
  findActiveUserByEmail: vi.fn(),
}));

// Real bcrypt, but spied, to see that a missing user still runs a check.
vi.mock('../../src/lib/password.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/lib/password.js')>();
  return { hash: real.hash, verify: vi.fn(real.verify) };
});

const PASSWORD = 'right-password';
let user: UserWithRole;

beforeAll(async () => {
  user = {
    id: 'd05ca123-bec7-472b-8d68-fae30d341206',
    email: 'ra@rolodesk.local',
    passwordHash: await hash(PASSWORD),
    name: 'Seed RA',
    roleId: 1,
    timeZone: 'UTC',
    tokenVersion: 3,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 1, name: 'RA', createdAt: new Date(), updatedAt: new Date() },
  };
});

beforeEach(() => {
  vi.mocked(findActiveUserByEmail).mockReset();
  vi.mocked(password.verify).mockClear();
});

function decode(token: string) {
  const [header, payload] = token.split('.');
  return {
    header: JSON.parse(Buffer.from(header, 'base64url').toString()),
    payload: JSON.parse(Buffer.from(payload, 'base64url').toString()),
  };
}

describe('signIn', () => {
  it('returns the user with their role name and time zone for the right password', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    const result = await signIn({ email: 'ra@rolodesk.local', password: PASSWORD });

    expect(result.user).toEqual({
      id: user.id,
      email: 'ra@rolodesk.local',
      name: 'Seed RA',
      role: 'RA',
      timeZone: 'UTC',
    });
  });

  it('returns an HS256 token with sub = user ID, ver = token_version, lasting 7 days', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    const { token } = await signIn({ email: 'ra@rolodesk.local', password: PASSWORD });
    const { header, payload } = decode(token);

    expect(header.alg).toBe('HS256');
    expect(payload.sub).toBe(user.id);
    expect(payload.ver).toBe(3);
    expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
  });

  it('puts nothing but sub, ver, iat and exp in the token (no role)', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    const { token } = await signIn({ email: 'ra@rolodesk.local', password: PASSWORD });

    expect(Object.keys(decode(token).payload).sort()).toEqual(['exp', 'iat', 'sub', 'ver']);
  });

  it('looks the user up by the email given', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    await signIn({ email: 'RA@rolodesk.local', password: PASSWORD });

    expect(findActiveUserByEmail).toHaveBeenCalledWith('RA@rolodesk.local');
  });

  it('throws Unauthorized "Invalid email or password" for a wrong password', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    const error = await signIn({ email: 'ra@rolodesk.local', password: 'wrong' }).catch((e) => e);

    expect(error).toBeInstanceOf(Unauthorized);
    expect(error.status).toBe(401);
    expect(error.message).toBe('Invalid email or password');
  });

  it('throws the same Unauthorized when no active user has the email (unknown or deleted)', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(null);

    const error = await signIn({ email: 'x@rolodesk.local', password: 'wrong' }).catch((e) => e);

    expect(error).toBeInstanceOf(Unauthorized);
    expect(error.message).toBe('Invalid email or password');
  });

  it('still runs a bcrypt check when no user is found', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(null);

    await signIn({ email: 'x@rolodesk.local', password: 'wrong' }).catch(() => undefined);

    expect(password.verify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(password.verify).mock.calls[0][0]).toBe('wrong');
  });
});
