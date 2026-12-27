import { Prisma } from '@prisma/client';
import { billableMinutes, creditsFor } from '../lib/billing.js';
import type { Db } from '../types/db.types.js';
import type { CallBookingData, CallCompletionData, CallRecord } from '../types/projects.types.js';
import { CallStatus } from '../types/projects.types.js';
import { prisma } from './prisma.js';

// Includes deleted users, so past calls keep their names.
export const CALL_INCLUDE = {
  bookedBy: { select: { id: true, name: true } },
  completedBy: { select: { id: true, name: true } },
} satisfies Prisma.CallInclude;

export async function hasCall(pipelineEntryId: string, db: Db = prisma): Promise<boolean> {
  return (await db.call.findUnique({ where: { pipelineEntryId }, select: { id: true } })) !== null;
}

// Returns null if another write already added a call to the entry.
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

// A void call has no fee and no credits (PRD 04). The locked rate stays.
export async function voidCall(id: string, db: Db = prisma): Promise<void> {
  await db.call.update({
    where: { id },
    data: { status: CallStatus.Void, billableMinutes: null, feeAmount: null, credits: null },
  });
}

// One query for the whole page of projects. A project with no calls gets 0.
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
      status: { in: [CallStatus.Completed, CallStatus.Scheduled] },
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
      call.status === CallStatus.Completed
        ? (call.credits?.toNumber() ?? 0)
        : creditsFor(billableMinutes(call.plannedMinutes));
    const { projectId } = call.pipelineEntry;
    sums.set(projectId, (sums.get(projectId) ?? 0) + credits);
  }
  return sums;
}

export async function sumProjectCredits(projectId: string, db: Db = prisma): Promise<number> {
  return (await sumCreditsByProject([projectId], db)).get(projectId) ?? 0;
}
