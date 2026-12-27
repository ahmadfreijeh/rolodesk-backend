import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  createCall,
  sumCreditsByProject,
  sumProjectCredits,
  voidCall,
} from '../../src/repositories/calls.repository.js';
import type { Db } from '../../src/types/db.types.js';
import { ENTRY_ID, PROJECT_ID, RA_ID, callRecord } from '../helpers/projects.fixtures.js';

// A stand-in for the Prisma client: only the call methods these functions use.
function fakeDb(call: Record<string, unknown>): Db {
  return { call } as unknown as Db;
}

// A call row as sumCreditsByProject selects it.
function sumRow(
  projectId: string,
  status: 'Completed' | 'Scheduled',
  plannedMinutes: number,
  credits: string | null = null,
) {
  return {
    status,
    plannedMinutes,
    credits: credits === null ? null : new Prisma.Decimal(credits),
    pipelineEntry: { projectId },
  };
}

const OTHER_PROJECT_ID = '5b1f6a43-58d2-4a6e-9a43-0c7cf1f1a0aa';

// TASK-023 / TASK-025 / TASK-026: the budget sum counts Completed credits and
// the planned credits of Scheduled calls, and leaves Void calls out.
describe('sumProjectCredits', () => {
  it('adds the saved credits of Completed calls to the planned credits of Scheduled calls', async () => {
    const db = fakeDb({
      findMany: vi.fn().mockResolvedValue([
        sumRow(PROJECT_ID, 'Completed', 60, '1.25'),
        // 37 planned -> 45 billable -> 0.75; 120 planned -> 2 credits.
        sumRow(PROJECT_ID, 'Scheduled', 37),
        sumRow(PROJECT_ID, 'Scheduled', 120),
      ]),
    });

    expect(await sumProjectCredits(PROJECT_ID, db)).toBe(4);
  });

  it('uses the saved credits of a Completed call, not its planned minutes', async () => {
    // Planned 30 (0.5) but completed at 37 minutes: 0.75 was saved.
    const db = fakeDb({
      findMany: vi.fn().mockResolvedValue([sumRow(PROJECT_ID, 'Completed', 30, '0.75')]),
    });

    expect(await sumProjectCredits(PROJECT_ID, db)).toBe(0.75);
  });

  it('reads only Completed and Scheduled calls on this project, so Void calls are left out', async () => {
    const findMany = vi.fn().mockResolvedValue([]);

    expect(await sumProjectCredits(PROJECT_ID, fakeDb({ findMany }))).toBe(0);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where).toEqual({
      status: { in: ['Completed', 'Scheduled'] },
      pipelineEntry: { projectId: { in: [PROJECT_ID] } },
    });
  });
});

// TASK-026: the sums for a whole page of projects in one query.
describe('sumCreditsByProject', () => {
  it('sums 0.75 Completed and a 30-minute Scheduled call to 1.25', async () => {
    const db = fakeDb({
      findMany: vi
        .fn()
        .mockResolvedValue([
          sumRow(PROJECT_ID, 'Completed', 30, '0.75'),
          sumRow(PROJECT_ID, 'Scheduled', 30),
        ]),
    });

    const sums = await sumCreditsByProject([PROJECT_ID], db);

    expect(sums.get(PROJECT_ID)).toBe(1.25);
  });

  it('sums each project apart with one query for all of them', async () => {
    const findMany = vi
      .fn()
      .mockResolvedValue([
        sumRow(PROJECT_ID, 'Completed', 30, '0.75'),
        sumRow(OTHER_PROJECT_ID, 'Scheduled', 60),
        sumRow(PROJECT_ID, 'Scheduled', 30),
      ]);

    const sums = await sumCreditsByProject([PROJECT_ID, OTHER_PROJECT_ID], fakeDb({ findMany }));

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where).toEqual({
      status: { in: ['Completed', 'Scheduled'] },
      pipelineEntry: { projectId: { in: [PROJECT_ID, OTHER_PROJECT_ID] } },
    });
    expect(sums.get(PROJECT_ID)).toBe(1.25);
    expect(sums.get(OTHER_PROJECT_ID)).toBe(1);
  });

  it('returns 0 for a project with no calls', async () => {
    const db = fakeDb({
      findMany: vi.fn().mockResolvedValue([sumRow(PROJECT_ID, 'Scheduled', 60)]),
    });

    const sums = await sumCreditsByProject([PROJECT_ID, OTHER_PROJECT_ID], db);

    expect(sums.get(OTHER_PROJECT_ID)).toBe(0);
    expect([...sums.keys()]).toEqual([PROJECT_ID, OTHER_PROJECT_ID]);
  });

  it('makes no query for an empty page', async () => {
    const findMany = vi.fn();

    const sums = await sumCreditsByProject([], fakeDb({ findMany }));

    expect(findMany).not.toHaveBeenCalled();
    expect(sums.size).toBe(0);
  });
});

describe('createCall', () => {
  const data = {
    pipelineEntryId: ENTRY_ID,
    startsAt: new Date('2027-01-05T14:00:00Z'),
    plannedMinutes: 60,
    status: 'Scheduled' as const,
    bookedById: RA_ID,
  };

  it('returns the created call', async () => {
    const call = callRecord();
    expect(await createCall(data, fakeDb({ create: vi.fn().mockResolvedValue(call) }))).toBe(call);
  });

  it('returns null when the entry already has a call (P2002)', async () => {
    const err = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
    });

    expect(await createCall(data, fakeDb({ create: vi.fn().mockRejectedValue(err) }))).toBeNull();
  });

  it('rethrows any other error', async () => {
    const err = new Error('connection lost');

    await expect(createCall(data, fakeDb({ create: vi.fn().mockRejectedValue(err) }))).rejects.toBe(
      err,
    );
  });
});

// TASK-025
describe('voidCall', () => {
  it('sets the call status to Void and clears the booked fee and credits', async () => {
    const update = vi.fn().mockResolvedValue({});

    await voidCall('call-1', fakeDb({ update }));

    expect(update).toHaveBeenCalledWith({
      where: { id: 'call-1' },
      data: { status: 'Void', billableMinutes: null, feeAmount: null, credits: null },
    });
  });
});
