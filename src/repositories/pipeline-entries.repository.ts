import { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type {
  PipelineEntryData,
  PipelineEntryRecord,
  PipelineEntryStageData,
} from '../types/projects.types.js';
import { CALL_INCLUDE } from './calls.repository.js';
import { prisma } from './prisma.js';

// The expert's name, the fields compliance is worked out from, and the call.
const ENTRY_INCLUDE = {
  expert: { select: { id: true, name: true, termsSignedAt: true, conflictCheckPassed: true } },
  call: { include: CALL_INCLUDE },
} satisfies Prisma.PipelineEntryInclude;

// Every entry on the project, in the order they were added. Entries are never
// deleted, so there is no deleted_at to filter.
export function findPipelineEntries(
  projectId: string,
  db: Db = prisma,
): Promise<PipelineEntryRecord[]> {
  return db.pipelineEntry.findMany({
    where: { projectId },
    include: ENTRY_INCLUDE,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function isExpertOnProject(
  projectId: string,
  expertId: string,
  db: Db = prisma,
): Promise<boolean> {
  return (
    (await db.pipelineEntry.findUnique({
      where: { projectId_expertId: { projectId, expertId } },
      select: { id: true },
    })) !== null
  );
}

// Creates the entry, or returns null if the expert was added to the project by
// another write first (the unique key on project_id and expert_id).
export async function createPipelineEntry(
  data: PipelineEntryData,
  db: Db = prisma,
): Promise<PipelineEntryRecord | null> {
  try {
    return await db.pipelineEntry.create({ data, include: ENTRY_INCLUDE });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return null;
    }
    throw err;
  }
}

// Locks the entry row until the transaction ends (SELECT ... FOR UPDATE), so
// two moves of the same entry run one after the other, then reads it. Returns
// null if there is no such entry on this project.
export async function lockPipelineEntry(
  id: string,
  projectId: string,
  db: Db,
): Promise<PipelineEntryRecord | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM pipeline_entries
    WHERE id = ${id}::uuid AND project_id = ${projectId}::uuid
    FOR UPDATE`;
  if (rows.length === 0) {
    return null;
  }
  return db.pipelineEntry.findUnique({ where: { id }, include: ENTRY_INCLUDE });
}

export function updatePipelineEntryStage(
  id: string,
  data: PipelineEntryStageData,
  db: Db = prisma,
): Promise<PipelineEntryRecord> {
  return db.pipelineEntry.update({ where: { id }, data, include: ENTRY_INCLUDE });
}
