import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/app.js';
import { sign } from '../../src/lib/jwt.js';
import {
  createCall,
  hasCall,
  sumProjectCredits,
  updateCallCompletion,
  voidCall,
} from '../../src/repositories/calls.repository.js';
import { findActiveExpertRate } from '../../src/repositories/experts.repository.js';
import {
  findPipelineEntries,
  lockPipelineEntry,
  updatePipelineEntryStage,
} from '../../src/repositories/pipeline-entries.repository.js';
import {
  findActiveProject,
  lockActiveProject,
} from '../../src/repositories/projects.repository.js';
import { findUserByIdWithRole } from '../../src/repositories/users.repository.js';
import type { PipelineStage } from '../../src/types/projects.types.js';
import type { RoleName } from '../../src/types/roles.types.js';
import type { UserWithRole } from '../../src/types/users.types.js';
import {
  ENTRY_ID,
  PROJECT_ID,
  RA_ID,
  callRecord,
  entryRecord,
  projectRecord,
} from '../helpers/projects.fixtures.js';

vi.mock('../../src/repositories/prisma.js', () => ({
  prisma: {},
  inTransaction: vi.fn((work: (db: unknown) => unknown) => work({})),
}));
vi.mock('../../src/repositories/users.repository.js', () => ({
  findActiveUserByEmail: vi.fn(),
  findUserByIdWithRole: vi.fn(),
}));
vi.mock('../../src/repositories/calls.repository.js', () => ({
  CALL_INCLUDE: {},
  hasCall: vi.fn(),
  createCall: vi.fn(),
  updateCallCompletion: vi.fn(),
  voidCall: vi.fn(),
  sumProjectCredits: vi.fn(),
}));
vi.mock('../../src/repositories/pipeline-entries.repository.js', () => ({
  findPipelineEntries: vi.fn(),
  isExpertOnProject: vi.fn(),
  createPipelineEntry: vi.fn(),
  lockPipelineEntry: vi.fn(),
  updatePipelineEntryStage: vi.fn(),
}));
vi.mock('../../src/repositories/projects.repository.js', () => ({
  findActiveProject: vi.fn(),
  findProjects: vi.fn(),
  lockActiveProject: vi.fn(),
}));
vi.mock('../../src/repositories/experts.repository.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/repositories/experts.repository.js')>()),
  findActiveExpertRate: vi.fn(),
}));

const USER_IDS: Record<RoleName, string> = {
  RA: RA_ID,
  PM: '0e5c2a10-1111-4111-8111-000000000002',
  CO: '0e5c2a10-1111-4111-8111-000000000003',
  Admin: '0e5c2a10-1111-4111-8111-000000000004',
};

function userWithRole(role: RoleName): UserWithRole {
  return {
    id: USER_IDS[role],
    email: `${role.toLowerCase()}@rolodesk.local`,
    passwordHash: 'x',
    name: `Seed ${role}`,
    roleId: 1,
    timeZone: 'UTC',
    tokenVersion: 0,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    role: { id: 1, name: role, createdAt: new Date(), updatedAt: new Date() },
  };
}

function tokenFor(role: RoleName): string {
  return `Bearer ${sign({ userId: USER_IDS[role], tokenVersion: 0 })}`;
}

const CALL_URL = `/projects/${PROJECT_ID}/pipeline-entries/${ENTRY_ID}/call`;
const COMPLETE_URL = `${CALL_URL}/complete`;
const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(findUserByIdWithRole).mockImplementation(async (id) => {
    const role = (Object.keys(USER_IDS) as RoleName[]).find((r) => USER_IDS[r] === id);
    return role ? userWithRole(role) : null;
  });
});

function book(body: object, role: RoleName = 'RA', url = CALL_URL) {
  return request(app).post(url).set('Authorization', tokenFor(role)).send(body);
}

function complete(body: object, role: RoleName = 'RA', url = COMPLETE_URL) {
  return request(app).patch(url).set('Authorization', tokenFor(role)).send(body);
}

describe('POST /projects/:id/pipeline-entries/:entryId/call (TASK-023)', () => {
  function setupBooking({
    used = 0,
    stage = 'Selected',
  }: { used?: number; stage?: PipelineStage } = {}) {
    vi.mocked(lockActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(lockPipelineEntry).mockResolvedValue(entryRecord({ stage }));
    vi.mocked(hasCall).mockResolvedValue(false);
    vi.mocked(sumProjectCredits).mockResolvedValue(used);
    vi.mocked(findActiveExpertRate).mockResolvedValue({
      hourlyRate: new Prisma.Decimal(300),
      currency: 'EUR',
    });
    vi.mocked(createCall).mockImplementation(async (data) =>
      callRecord({
        startsAt: data.startsAt,
        plannedMinutes: data.plannedMinutes,
        billableMinutes: data.billableMinutes,
        rateSnapshot: data.rateSnapshot,
        currencySnapshot: data.currencySnapshot,
        feeAmount: data.feeAmount,
        credits: new Prisma.Decimal(data.credits),
      }),
    );
    vi.mocked(updatePipelineEntryStage).mockImplementation(async (_id, data) =>
      entryRecord({ stage: data.stage }),
    );
  }

  it('returns 201 with the Scheduled call for an RA booking a Selected expert', async () => {
    setupBooking();

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'Scheduled',
      startsAt: FUTURE,
      plannedMinutes: 60,
      actualMinutes: null,
      billableMinutes: 60,
      credits: 1,
      fee: { amount: 300, currency: 'EUR' },
      bookedBy: { id: RA_ID, name: 'Seed RA' },
      completedBy: null,
      completedAt: null,
    });
    expect(updatePipelineEntryStage).toHaveBeenCalledWith(
      ENTRY_ID,
      { stage: 'Scheduled', reason: null, updatedById: RA_ID },
      expect.anything(),
    );
  });

  it('returns 404 "Expert not found" when the expert was deleted', async () => {
    setupBooking();
    vi.mocked(findActiveExpertRate).mockResolvedValue(null);

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Expert not found');
  });

  it('returns 422 for a Screened expert', async () => {
    setupBooking({ stage: 'Screened' });

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RuleBroken');
  });

  it('returns 409 for a second booking on the same entry', async () => {
    setupBooking();
    vi.mocked(hasCall).mockResolvedValue(true);

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('The expert already has a call on this project');
  });

  it('returns 422 over the budget and 201 exactly on the budget', async () => {
    setupBooking({ used: 8 });

    const over = await book({ startsAt: FUTURE, plannedMinutes: 135 });
    expect(over.status).toBe(422);
    expect(over.body.error.message).toBe(
      'This call would take the project over its call budget: 10.25 of 10 credits',
    );

    const exact = await book({ startsAt: FUTURE, plannedMinutes: 120 });
    expect(exact.status).toBe(201);
  });

  it('returns 422 "This project is closed" on a closed project', async () => {
    setupBooking();
    vi.mocked(lockActiveProject).mockResolvedValue(projectRecord({ status: 'Closed' }));

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('This project is closed');
  });

  it('returns 404 "Project not found" for an unknown project', async () => {
    setupBooking();
    vi.mocked(lockActiveProject).mockResolvedValue(null);

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Project not found');
  });

  it('returns 404 "Pipeline entry not found" for an entry on another project', async () => {
    setupBooking();
    vi.mocked(lockPipelineEntry).mockResolvedValue(null);

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Pipeline entry not found');
  });

  it.each(['PM', 'CO'] as const)('returns 403 for a %s', async (role) => {
    setupBooking();

    const res = await book({ startsAt: FUTURE, plannedMinutes: 60 }, role);

    expect(res.status).toBe(403);
    expect(createCall).not.toHaveBeenCalled();
  });

  it('returns 401 with no token', async () => {
    const res = await request(app).post(CALL_URL).send({ startsAt: FUTURE, plannedMinutes: 60 });

    expect(res.status).toBe(401);
  });

  it.each([
    ['a start in the past', { startsAt: '2020-01-01T10:00:00Z', plannedMinutes: 60 }, 'startsAt'],
    [
      'a start with an offset',
      { startsAt: '2099-01-05T14:00:00+02:00', plannedMinutes: 60 },
      'startsAt',
    ],
    ['0 minutes', { startsAt: FUTURE, plannedMinutes: 0 }, 'plannedMinutes'],
    ['481 minutes', { startsAt: FUTURE, plannedMinutes: 481 }, 'plannedMinutes'],
    ['1.5 minutes', { startsAt: FUTURE, plannedMinutes: 1.5 }, 'plannedMinutes'],
    ['a missing plannedMinutes', { startsAt: FUTURE }, 'plannedMinutes'],
  ])('returns 400 for %s', async (_name, body, path) => {
    const res = await book(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ValidationError');
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toContain(path);
    expect(lockActiveProject).not.toHaveBeenCalled();
  });

  it('returns 400 for a bad entry UUID', async () => {
    const res = await book(
      { startsAt: FUTURE, plannedMinutes: 60 },
      'RA',
      `/projects/${PROJECT_ID}/pipeline-entries/not-a-uuid/call`,
    );

    expect(res.status).toBe(400);
  });
});

describe('GET /projects/:id shows each entry with its call (TASK-023)', () => {
  it('returns the call on a booked entry and null on an entry with no call', async () => {
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(findPipelineEntries).mockResolvedValue([
      entryRecord({ stage: 'Scheduled', call: callRecord() }),
      entryRecord({ id: '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a0ff', stage: 'Selected', call: null }),
    ]);

    const res = await request(app)
      .get(`/projects/${PROJECT_ID}`)
      .set('Authorization', tokenFor('PM'));

    expect(res.status).toBe(200);
    expect(res.body.pipeline[0]).toMatchObject({
      stage: 'Scheduled',
      call: { status: 'Scheduled', startsAt: '2027-01-05T14:00:00.000Z', plannedMinutes: 60 },
    });
    expect(res.body.pipeline[1].call).toBeNull();
  });
});

describe('PATCH /projects/:id/pipeline-entries/:entryId/call/complete (TASK-024)', () => {
  // Booked for 60 minutes at a locked 300 EUR.
  function setupCompletion(
    call = callRecord({
      status: 'Scheduled',
      billableMinutes: 60,
      rateSnapshot: new Prisma.Decimal(300),
      currencySnapshot: 'EUR',
      feeAmount: new Prisma.Decimal(300),
      credits: new Prisma.Decimal(1),
    }),
  ) {
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(lockPipelineEntry).mockResolvedValue(entryRecord({ stage: 'Scheduled', call }));
    vi.mocked(updateCallCompletion).mockImplementation(async (id, data) =>
      callRecord({
        id,
        status: data.status,
        actualMinutes: data.actualMinutes,
        billableMinutes: data.billableMinutes,
        rateSnapshot: data.rateSnapshot,
        currencySnapshot: data.currencySnapshot,
        feeAmount: data.feeAmount,
        credits: new Prisma.Decimal(data.credits),
        completedById: data.completedById,
        completedAt: data.completedAt,
        completedBy: { id: RA_ID, name: 'Seed RA' },
      }),
    );
    vi.mocked(updatePipelineEntryStage).mockImplementation(async (_id, data) =>
      entryRecord({ stage: data.stage }),
    );
  }

  it('returns 200 with 45 billable minutes, 0.75 credits and a 225 EUR fee for 37 minutes', async () => {
    setupCompletion();

    const res = await complete({ actualMinutes: 37 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'Completed',
      actualMinutes: 37,
      billableMinutes: 45,
      credits: 0.75,
      fee: { amount: 225, currency: 'EUR' },
      completedBy: { id: RA_ID, name: 'Seed RA' },
    });
    expect(typeof res.body.completedAt).toBe('string');
    expect(updatePipelineEntryStage).toHaveBeenCalledWith(
      ENTRY_ID,
      { stage: 'Completed', reason: null, updatedById: RA_ID },
      expect.anything(),
    );
  });

  it('returns 422 when completing the call again', async () => {
    setupCompletion(callRecord({ status: 'Completed' }));

    const res = await complete({ actualMinutes: 37 });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('The call is already completed, which is final');
  });

  it('returns 404 "Call not found" for an entry with no call', async () => {
    setupCompletion();
    vi.mocked(lockPipelineEntry).mockResolvedValue(entryRecord({ call: null }));

    const res = await complete({ actualMinutes: 37 });

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Call not found');
  });

  it('returns 422 "This project is closed" on a closed project', async () => {
    setupCompletion();
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord({ status: 'Closed' }));

    const res = await complete({ actualMinutes: 37 });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('This project is closed');
  });

  it('uses the rate locked at booking even if the expert was deleted since', async () => {
    setupCompletion();
    vi.mocked(findActiveExpertRate).mockResolvedValue(null);

    const res = await complete({ actualMinutes: 37 });

    expect(res.status).toBe(200);
    expect(res.body.fee).toEqual({ amount: 225, currency: 'EUR' });
  });

  it.each(['PM', 'CO'] as const)('returns 403 for a %s', async (role) => {
    setupCompletion();

    const res = await complete({ actualMinutes: 37 }, role);

    expect(res.status).toBe(403);
    expect(updateCallCompletion).not.toHaveBeenCalled();
  });

  it('returns 401 with no token', async () => {
    const res = await request(app).patch(COMPLETE_URL).send({ actualMinutes: 37 });

    expect(res.status).toBe(401);
  });

  it.each([[0], [481], [1.5]])('returns 400 for %d minutes', async (actualMinutes) => {
    const res = await complete({ actualMinutes });

    expect(res.status).toBe(400);
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['actualMinutes']);
    expect(findActiveProject).not.toHaveBeenCalled();
  });

  it('returns 400 for a missing actualMinutes', async () => {
    const res = await complete({});

    expect(res.status).toBe(400);
  });
});

describe('PATCH /projects/:id/pipeline-entries/:entryId/stage voids a booked call (TASK-025)', () => {
  it('returns 200 with the entry Rejected and its call Void', async () => {
    vi.mocked(findActiveProject).mockResolvedValue(projectRecord());
    vi.mocked(lockPipelineEntry).mockResolvedValue(
      entryRecord({ stage: 'Scheduled', call: callRecord({ status: 'Scheduled' }) }),
    );
    vi.mocked(updatePipelineEntryStage).mockImplementation(async (_id, data) =>
      entryRecord({ stage: data.stage, reason: data.reason, call: callRecord({ status: 'Void' }) }),
    );

    const res = await request(app)
      .patch(`/projects/${PROJECT_ID}/pipeline-entries/${ENTRY_ID}/stage`)
      .set('Authorization', tokenFor('RA'))
      .send({ stage: 'Rejected', reason: 'Client changed scope' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      stage: 'Rejected',
      reason: 'Client changed scope',
      call: { status: 'Void', credits: null, fee: null },
    });
    expect(voidCall).toHaveBeenCalledTimes(1);
  });
});
