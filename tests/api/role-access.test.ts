import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/app.js';
import { sign } from '../../src/lib/jwt.js';
import { findUserByIdWithRole } from '../../src/repositories/users.repository.js';
import { ROLE_NAMES } from '../../src/types/roles.types.js';
import type { RoleName } from '../../src/types/roles.types.js';

vi.mock('../../src/repositories/users.repository.js', () => ({
  findActiveUserByEmail: vi.fn(),
  findUserByIdWithRole: vi.fn(),
}));

const USER_ID = '0e5c2a10-1111-4111-8111-000000000009';
const auth = `Bearer ${sign({ userId: USER_ID, tokenVersion: 0 })}`;

function signInAs(role: RoleName) {
  vi.mocked(findUserByIdWithRole).mockResolvedValue({
    id: USER_ID,
    email: 'user@rolodesk.local',
    passwordHash: 'x',
    name: 'Test User',
    roleId: 1,
    timeZone: 'UTC',
    tokenVersion: 0,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 1, name: role, createdAt: new Date(), updatedAt: new Date() },
  });
}

// Who may use each route (PRD 01). Every request below is invalid on purpose
// (bad id, paging or body), so an allowed role stops at the 400 from
// validation, after the role check, and never reaches the database.
const ROUTES: ['get' | 'post' | 'put' | 'patch' | 'delete', string, RoleName[]][] = [
  ['get', '/experts?page=0', ['RA', 'PM', 'CO']],
  ['get', '/experts/bad', ['RA', 'PM', 'CO']],
  ['post', '/experts', ['RA']],
  ['patch', '/experts/bad', ['RA']],
  ['put', '/experts/bad/compliance', ['CO']],
  ['post', '/experts/bad/employments', ['RA']],
  ['patch', '/experts/bad/employments/bad', ['RA']],
  ['delete', '/experts/bad/employments/bad', ['RA']],
  ['get', '/companies?page=0', ['RA', 'PM', 'CO']],
  ['post', '/companies', ['RA']],
  ['get', '/clients?page=0', ['RA', 'PM']],
  ['get', '/projects?page=0', ['RA', 'PM']],
  ['get', '/projects/bad', ['RA', 'PM']],
  ['post', '/projects/bad/pipeline-entries', ['RA']],
  ['patch', '/projects/bad/pipeline-entries/bad/stage', ['RA']],
  ['post', '/projects/bad/pipeline-entries/bad/call', ['RA']],
  ['patch', '/projects/bad/pipeline-entries/bad/call/complete', ['RA']],
];

const CASES = ROUTES.flatMap(([method, path, allowed]) =>
  ROLE_NAMES.map((role) => ({ method, path, role, status: allowed.includes(role) ? 400 : 403 })),
);

describe('role access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(CASES)('$role on $method $path gets $status', async ({ method, path, role, status }) => {
    signInAs(role);
    const res = await request(app)[method](path).set('Authorization', auth).send({});
    expect(res.status).toBe(status);
  });
});
