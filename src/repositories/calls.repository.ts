import { Prisma } from '@prisma/client';
import { billableMinutes, creditsFor } from '../lib/billing.js';
import type { Db } from '../types/db.types.js';
import type { CallBookingData, CallCompletionData, CallRecord } from '../types/projects.types.js';
import { CALL_STATUSES } from '../types/projects.types.js';
import { prisma } from './prisma.js';

// Who booked and completed the call, including deleted users, so past calls
// keep their names.
export const CALL_INCLUDE = {
  bookedBy: { select: { id: true, name: true } },
  completedBy: { select: { id: true, name: true } },
} satisfies Prisma.CallInclude;

export async function hasCall(pipelineEntryId: string, db: Db = prisma): Promise<boolean> {
  return (await db.call.findUnique({ where: { pipelineEntryId }, select: { id: true } })) !== null;
}

// Creates the call, or returns null if the entry got a call from another write
// first (the unique key on pipeline_entry_id).
export async function createCall(
  data: CallBookingData,
  db: Db = prisma,
): Promise<CallRecord | null> {
  try {
    return await db.call.create({ data, include: CALL_INCLUDE });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return null;
    }
    throw err;
  }
}

export function updateCallCompletion(
  id: string,
  data: CallCompletionData,
  db: Db = prisma,
): Promise<CallRecord> {
  return db.call.update({ where: { id }, data, include: CALL_INCLUDE });
}

// A Void call has no fee and no credits, and stops counting against the budget
// (PRD 04).
export async function voidCall(id: string, db: Db = prisma): Promise<void> {
  await db.call.update({ where: { id }, data: { status: CALL_STATUSES.void } });
}

// The credits a project's calls take from its budget (PRD 04): the saved
// credits of Completed calls plus the planned credits of Scheduled calls.
// Void calls are left out. TASK-026 reuses this.
export async function sumProjectCredits(projectId: string, db: Db = prisma): Promise<number> {
  const [completed, scheduled] = await Promise.all([
    db.call.aggregate({
      where: { status: CALL_STATUSES.completed, pipelineEntry: { projectId } },
      _sum: { credits: true },
    }),
    db.call.findMany({
      where: { status: CALL_STATUSES.scheduled, pipelineEntry: { projectId } },
      select: { plannedMinutes: true },
    }),
  ]);
  const planned = scheduled.reduce(
    (sum, call) => sum + creditsFor(billableMinutes(call.plannedMinutes)),
    0,
  );
  return (completed._sum.credits?.toNumber() ?? 0) + planned;
}
