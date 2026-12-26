import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../src/app.js';
import { sign } from '../../src/lib/jwt.js';
import { prisma } from '../../src/repositories/prisma.js';
import { findPipelineEntries } from '../../src/repositories/pipeline-entries.repository.js';
import { findActiveProject, findProjects } from '../../src/repositories/projects.repository.js';
import { findUserByIdWithRole } from '../../src/repositories/users.repository.js';
import type { UserWithRole } from '../../src/types/users.types.js';
import { PROJECT_ID, projectRecord } from '../helpers/projects.fixtures.js';

// The calls repository is real here, so the list and the details go through
// the same sum. Only the Prisma call query is faked: it returns the call rows
// (as sumCreditsByProject selects them) for the projects asked for.
vi.mock('../../src/repositories/prisma.js', () => ({
  prisma: { call: { findMany: vi.fn() } },
  inTransaction: vi.fn((work: (db: unknown) => unknown) => work({})),
}));
vi.mock('../../src/repositories/users.repository.js', () => ({
  findActiveUserByEmail: vi.fn(),
  findUserByIdWithRole: vi.fn(),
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

const PM_ID = '0e5c2a10-1111-4111-8111-000000000002';
const EMPTY_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a0aa';
const EXACT_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a0bb';

const pm: UserWithRole = {
  id: PM_ID,
  email: 'pm@rolodesk.local',
  passwordHash: 'x',
  name: 'Seed PM',
  roleId: 2,
  timeZone: 'UTC',
  tokenVersion: 0,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  role: { id: 2, name: 'PM', createdAt: new Date(), updatedAt: new Date() },
};
const auth = `Bearer ${sign({ userId: PM_ID, tokenVersion: 0 })}`;

// Call rows in the database, Void ones included: the query filter decides
// what counts, as the database would.
type Row = {
  projectId: string;
  status: 'Completed' | 'Scheduled' | 'Void';
  plannedMinutes: number;
  credits: string | null;
};
const ROWS: Row[] = [
  // Budget 1: completed at 37 minutes (0.75) + booked at 30 minutes (0.5).
  { projectId: PROJECT_ID, status: 'Completed', plannedMinutes: 30, credits: '0.75' },
  { projectId: PROJECT_ID, status: 'Scheduled', plannedMinutes: 30, credits: null },
  // A Void call would add 2 credits if it counted.
  { projectId: PROJECT_ID, status: 'Void', plannedMinutes: 120, credits: null },
  // Budget 1, booked at 60 minutes: exactly on the budget.
  { projectId: EXACT_ID, status: 'Scheduled', plannedMinutes: 60, credits: null },
];

const PROJECTS = [
  projectRecord({ callBudgetCredits: new Prisma.Decimal(1) }),
  projectRecord({ id: EMPTY_ID, callBudgetCredits: new Prisma.Decimal(1) }),
  projectRecord({ id: EXACT_ID, callBudgetCredits: new Prisma.Decimal(1) }),
];

const findCalls = vi.mocked(prisma.call.findMany as unknown as (args: unknown) => unknown);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(findUserByIdWithRole).mockResolvedValue(pm);
  vi.mocked(findProjects).mockResolvedValue({ items: PROJECTS, total: PROJECTS.length });
  vi.mocked(findActiveProject).mockImplementation(
    async (id) => PROJECTS.find((p) => p.id === id) ?? null,
  );
  vi.mocked(findPipelineEntries).mockResolvedValue([]);
  findCalls.mockImplementation(async (args) => {
    const { where } = args as {
      where: { status: { in: string[] }; pipelineEntry: { projectId: { in: string[] } } };
    };
    return ROWS.filter(
      (row) =>
        where.status.in.includes(row.status) &&
        where.pipelineEntry.projectId.in.includes(row.projectId),
    ).map((row) => ({
      status: row.status,
      plannedMinutes: row.plannedMinutes,
      credits: row.credits === null ? null : new Prisma.Decimal(row.credits),
      pipelineEntry: { projectId: row.projectId },
    }));
  });
});

const getList = () => request(app).get('/projects').set('Authorization', auth);
const getOne = (id: string) => request(app).get(`/projects/${id}`).set('Authorization', auth);

describe('GET /projects/:id budget fields (TASK-026)', () => {
  it('shows 1.25 used and over budget for a 0.75 completed and a 0.5 booked call on a budget of 1, leaving the Void call out', async () => {
    const res = await getOne(PROJECT_ID);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ callBudgetCredits: 1, creditsUsed: 1.25, overBudget: true });
  });

  it('shows 0 used and not over budget for a project with no calls', async () => {
    const res = await getOne(EMPTY_ID);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ creditsUsed: 0, overBudget: false });
  });

  it('is not over budget when the credits used are exactly the budget', async () => {
    const res = await getOne(EXACT_ID);

    expect(res.body).toMatchObject({ creditsUsed: 1, overBudget: false });
  });
});

describe('GET /projects budget fields (TASK-026)', () => {
  it('shows the same creditsUsed and overBudget as the details for each project', async () => {
    const list = await getList();
    expect(list.status).toBe(200);

    for (const id of [PROJECT_ID, EMPTY_ID, EXACT_ID]) {
      const details = await getOne(id);
      const item = list.body.items.find((p: { id: string }) => p.id === id);
      expect(item).toMatchObject({
        creditsUsed: details.body.creditsUsed,
        overBudget: details.body.overBudget,
      });
    }
    expect(list.body.items.map((p: { creditsUsed: number }) => p.creditsUsed)).toEqual([
      1.25, 0, 1,
    ]);
  });

  it('loads the sums for the whole page in one query', async () => {
    await getList();

    expect(findCalls).toHaveBeenCalledTimes(1);
  });

  it('returns creditsUsed as a number', async () => {
    const list = await getList();

    expect(typeof list.body.items[0].creditsUsed).toBe('number');
    expect(typeof list.body.items[0].overBudget).toBe('boolean');
  });
});
