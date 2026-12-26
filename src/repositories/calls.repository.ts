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

// The credits each project's calls take from its budget (PRD 04): the saved
// credits of Completed calls plus the planned credits of Scheduled calls.
// Void calls are left out. One query for all the projects, so a page of the
// list needs no query per project (TASK-026). Every project asked for is in
// the result, with 0 if it has no calls. Credits are whole quarters, so the
// sums have no float error.
export async function sumCreditsByProject(
  projectIds: string[],
  db: Db = prisma,
): Promise<Map<string, number>> {
  const sums = new Map(projectIds.map((id) => [id, 0]));
  if (projectIds.length === 0) {
    return sums;
  }
  const calls = await db.call.findMany({
    where: {
      status: { in: [CALL_STATUSES.completed, CALL_STATUSES.scheduled] },
      pipelineEntry: { projectId: { in: projectIds } },
    },
    select: {
      status: true,
      credits: true,
      plannedMinutes: true,
      pipelineEntry: { select: { projectId: true } },
    },
  });
  for (const call of calls) {
    const credits =
      call.status === CALL_STATUSES.completed
        ? (call.credits?.toNumber() ?? 0)
        : creditsFor(billableMinutes(call.plannedMinutes));
    const { projectId } = call.pipelineEntry;
    sums.set(projectId, (sums.get(projectId) ?? 0) + credits);
  }
  return sums;
}

// The same sum for one project: the booking check (TASK-023) and the details.
export async function sumProjectCredits(projectId: string, db: Db = prisma): Promise<number> {
  return (await sumCreditsByProject([projectId], db)).get(projectId) ?? 0;
}
