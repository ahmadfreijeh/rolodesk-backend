import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/app.js';
import { hash } from '../../src/lib/password.js';
import { findActiveUserByEmail } from '../../src/repositories/users.repository.js';
import type { UserWithRole } from '../../src/types/users.types.js';

vi.mock('../../src/repositories/users.repository.js', () => ({
  findActiveUserByEmail: vi.fn(),
}));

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
    tokenVersion: 0,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 1, name: 'RA', createdAt: new Date(), updatedAt: new Date() },
  };
});

beforeEach(() => {
  vi.mocked(findActiveUserByEmail).mockReset();
});

function login(body: unknown) {
  return request(app)
    .post('/auth/login')
    .set('X-Request-Id', 'req-1')
    .send(body as object);
}

describe('POST /auth/login', () => {
  it('returns 200 with a token and the user, and sets no cookie', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    const res = await login({ email: 'ra@rolodesk.local', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(res.body.user).toEqual({
      id: user.id,
      email: 'ra@rolodesk.local',
      name: 'Seed RA',
      role: 'RA',
      timeZone: 'UTC',
    });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('returns 401 "Invalid email or password" for a wrong password', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);

    const res = await login({ email: 'ra@rolodesk.local', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: { code: 'Unauthorized', message: 'Invalid email or password', requestId: 'req-1' },
    });
  });

  it('returns the same 401 body for an unknown or deleted user as for a wrong password', async () => {
    vi.mocked(findActiveUserByEmail).mockResolvedValue(user);
    const wrongPassword = await login({ email: 'ra@rolodesk.local', password: 'wrong' });

    vi.mocked(findActiveUserByEmail).mockResolvedValue(null);
    const noUser = await login({ email: 'x@rolodesk.local', password: 'wrong' });

    expect(noUser.status).toBe(401);
    expect(noUser.body).toEqual(wrongPassword.body);
  });

  it('returns 400 with a field issue for a badly formed email', async () => {
    const res = await login({ email: 'not-an-email', password: 'x' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ValidationError');
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['email']);
    expect(findActiveUserByEmail).not.toHaveBeenCalled();
  });

  it('returns 400 with field issues when email and password are missing', async () => {
    const res = await login({});

    expect(res.status).toBe(400);
    expect(res.body.error.issues.map((i: { path: string }) => i.path).sort()).toEqual([
      'email',
      'password',
    ]);
  });

  it('returns 400 for an empty password', async () => {
    const res = await login({ email: 'ra@rolodesk.local', password: '' });

    expect(res.status).toBe(400);
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['password']);
  });
});
