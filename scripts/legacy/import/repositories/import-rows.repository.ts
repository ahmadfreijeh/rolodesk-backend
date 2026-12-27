import { Prisma } from '@prisma/client';
import type { ImportRow } from '@prisma/client';
import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type {
  ImportEntity,
  ImportIssue,
  ImportStatus,
  StagedRowInput,
} from '../../../../src/types/legacy-import.types.js';

// Rows the stage step must never touch again.
const DONE: ImportStatus[] = ['imported', 'merged'];

// Stages one row: inserts it, or replaces the staged copy of the same old
// record. Raw SQL, because the unique keys are partial indexes that Prisma's
// upsert can't target. Returns false if the row was left as it is (already
// imported or merged).
export async function upsertStagedRow(row: StagedRowInput, db: Db = prisma): Promise<boolean> {
  const conflict =
    row.legacyId === null
      ? Prisma.sql`("file", "line") WHERE "legacy_id" IS NULL`
      : Prisma.sql`("entity", "legacy_id") WHERE "legacy_id" IS NOT NULL`;
  const count = await db.$executeRaw`
    INSERT INTO "import_rows"
      ("id", "entity", "file", "line", "legacy_id", "raw", "status", "issues",
       "attempts", "last_run_at", "updated_at")
    VALUES
      (gen_random_uuid(), ${row.entity}::"import_entity", ${row.file}, ${row.line},
       ${row.legacyId}, ${JSON.stringify(row.raw)}::jsonb, ${row.status}::"import_status",
       ${JSON.stringify(row.issues)}::jsonb, 1, now(), now())
    ON CONFLICT ${conflict} DO UPDATE SET
      "file" = EXCLUDED."file",
      "line" = EXCLUDED."line",
      "raw" = EXCLUDED."raw",
      "status" = EXCLUDED."status",
      "issues" = EXCLUDED."issues",
      "cleaned" = NULL,
      "attempts" = "import_rows"."attempts" + 1,
      "last_run_at" = now(),
      "updated_at" = now()
    WHERE "import_rows"."status"::text NOT IN (${Prisma.join(DONE)})`;
  return count > 0;
}

export function findRows(
  entity: ImportEntity,
  statuses: ImportStatus[],
  db: Db = prisma,
): Promise<ImportRow[]> {
  return db.importRow.findMany({
    where: { entity, status: { in: statuses } },
    orderBy: [{ line: 'asc' }, { id: 'asc' }],
  });
}

export async function updateRow(
  id: string,
  data: {
    status?: ImportStatus;
    issues?: ImportIssue[];
    cleaned?: Prisma.InputJsonValue | null;
    mergedIntoId?: string | null;
    recordId?: string | null;
  },
  db: Db = prisma,
): Promise<void> {
  const { cleaned, issues, ...rest } = data;
  await db.importRow.update({
    where: { id },
    data: {
      ...rest,
      ...(issues !== undefined && { issues: issues as unknown as Prisma.InputJsonValue }),
      ...(cleaned !== undefined && { cleaned: cleaned ?? Prisma.DbNull }),
      attempts: { increment: 1 },
      lastRunAt: new Date(),
    },
  });
}

// Gives every row merged into this one the record it became.
export async function setMergedRecordId(
  intoId: string,
  recordId: string,
  db: Db = prisma,
): Promise<void> {
  await db.importRow.updateMany({ where: { mergedIntoId: intoId }, data: { recordId } });
}
