import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  createCall,
  sumProjectCredits,
  voidCall,
} from '../../src/repositories/calls.repository.js';
import type { Db } from '../../src/types/db.types.js';
import { ENTRY_ID, PROJECT_ID, RA_ID, callRecord } from '../helpers/projects.fixtures.js';

// A stand-in for the Prisma client: only the call methods these functions use.
function fakeDb(call: Record<string, unknown>): Db {
  return { call } as unknown as Db;
}

// TASK-023 / TASK-025: the budget sum counts Completed credits and the planned
// credits of Scheduled calls, and leaves Void calls out.
describe('sumProjectCredits', () => {
  it('adds the saved credits of Completed calls to the planned credits of Scheduled calls', async () => {
    const db = fakeDb({
      aggregate: vi.fn().mockResolvedValue({ _sum: { credits: new Prisma.Decimal('1.25') } }),
      // 37 planned -> 45 billable -> 0.75; 120 planned -> 2 credits.
      findMany: vi.fn().mockResolvedValue([{ plannedMinutes: 37 }, { plannedMinutes: 120 }]),
    });

    expect(await sumProjectCredits(PROJECT_ID, db)).toBe(4);
  });

  it('reads only Completed and Scheduled calls on this project, so Void calls are left out', async () => {
    const aggregate = vi.fn().mockResolvedValue({ _sum: { credits: null } });
    const findMany = vi.fn().mockResolvedValue([]);

    expect(await sumProjectCredits(PROJECT_ID, fakeDb({ aggregate, findMany }))).toBe(0);
    expect(aggregate.mock.calls[0][0].where).toEqual({
      status: 'Completed',
      pipelineEntry: { projectId: PROJECT_ID },
    });
    expect(findMany.mock.calls[0][0].where).toEqual({
      status: 'Scheduled',
      pipelineEntry: { projectId: PROJECT_ID },
    });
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
  it('sets the call status to Void', async () => {
    const update = vi.fn().mockResolvedValue({});

    await voidCall('call-1', fakeDb({ update }));

    expect(update).toHaveBeenCalledWith({ where: { id: 'call-1' }, data: { status: 'Void' } });
  });
});
