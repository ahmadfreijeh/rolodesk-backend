import { logger } from '../../../../src/lib/logger.js';
import { inTransaction } from '../../../../src/repositories/prisma.js';
import {
  DUPLICATE_ISSUES,
  GUESS_ISSUES,
  IMPORT_FILES,
  ISSUE_TYPES,
  ImportStatus,
} from '../../../../src/types/legacy-import.types.js';
import type {
  FixChoice,
  FixOptions,
  FixRow,
  FixSummary,
  ImportEntity,
  ImportIssue,
  ImportRecord,
} from '../../../../src/types/legacy-import.types.js';
import { findRows, updateRow } from '../repositories/import-rows.repository.js';
import { byLegacyId } from '../rules/matching.js';

const ALL = Object.values(ImportStatus);

type Decision = 'accept' | 'reject' | null;

function isDuplicate(type: string): boolean {
  return (DUPLICATE_ISSUES as readonly string[]).includes(type);
}

function isGuess({ certain, cleaned }: ImportIssue): boolean {
  return !certain && cleaned !== null;
}

function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

// A copy of the record as values by column, or null if it isn't one.
function toRecord(value: unknown): ImportRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(value).map(([column, one]) => [column, one == null ? '' : String(one)]),
  );
}

function toFixRow(row: FixRow['row']): FixRow {
  return {
    row,
    record: toRecord(row.cleaned ?? row.raw),
    status: row.status,
    issues: (row.issues as unknown as ImportIssue[]).map((one) => ({ ...one })),
    mergedIntoId: row.mergedIntoId,
    recordId: row.recordId,
  };
}

function choiceText({ legacyId, type }: FixChoice): string {
  return legacyId === null ? type : `${legacyId}:${type}`;
}

// Stops the run before anything is saved if a value of --accept or --reject
// can't be used.
function checkChoices(
  accept: FixChoice[],
  reject: FixChoice[],
  byLegacy: Map<string, FixRow[]>,
): void {
  const accepted = new Set(accept.map(choiceText));
  for (const [flag, choices] of [
    ['--accept', accept],
    ['--reject', reject],
  ] as const) {
    for (const choice of choices) {
      const { legacyId, type } = choice;
      if (!(ISSUE_TYPES as readonly string[]).includes(type)) {
        throw new Error(`${flag}: unknown issue type "${type}".`);
      }
      if (!(GUESS_ISSUES as readonly string[]).includes(type)) {
        throw new Error(
          `${flag}: "${type}" is never a guess. Certain fixes are applied on their own, and an issue with no fix needs its cleaned record set.`,
        );
      }
      if (flag === '--reject' && accepted.has(choiceText(choice))) {
        throw new Error(`"${choiceText(choice)}" is in both --accept and --reject.`);
      }
      if (legacyId === null) {
        continue;
      }
      const rows = byLegacy.get(legacyId);
      if (rows === undefined) {
        throw new Error(`${flag}: no staged row has old CRM ID ${legacyId}.`);
      }
      const found = rows.flatMap(({ issues }) => issues.filter((one) => one.applied_rule === type));
      if (found.length > 0 && !found.some(isGuess)) {
        throw new Error(`${flag}: the ${type} issue on row ${legacyId} is not a guess.`);
      }
    }
  }
}

// What a person said about an issue type on this row. A choice for the row
// comes before one for the whole type.
function decider(
  accept: FixChoice[],
  reject: FixChoice[],
): (row: FixRow, type: string) => Decision {
  const [accepted, rejected] = [new Set(accept.map(choiceText)), new Set(reject.map(choiceText))];
  return ({ row }, type) => {
    const one = row.legacyId === null ? null : `${row.legacyId}:${type}`;
    if (one !== null && rejected.has(one)) {
      return 'reject';
    }
    if (one !== null && accepted.has(one)) {
      return 'accept';
    }
    return rejected.has(type) ? 'reject' : accepted.has(type) ? 'accept' : null;
  };
}

function count(into: Record<string, number>, type: string): void {
  into[type] = (into[type] ?? 0) + 1;
}

// Fills the blanks of the row that stays from a merged row's values, and
// writes down what it took. Returns true if it took anything.
function fillBlanks(into: FixRow, from: FixRow): boolean {
  if (into.record === null || from.record === null) {
    return false;
  }
  const target = into.record;
  const taken = Object.entries(from.record).filter(
    ([column, value]) => !isBlank(value) && isBlank(target[column]),
  );
  if (taken.length === 0) {
    return false;
  }
  for (const [column, value] of taken) {
    target[column] = value;
  }
  into.issues.push({
    column: null,
    raw: null,
    issue: `Took ${taken.map(([column]) => column).join(', ')} from the row with old CRM ID ${from.row.legacyId}.`,
    cleaned: from.row.id,
    applied_rule: 'merge_filled',
    certain: true,
    applied: true,
  });
  if (into.status === 'clean') {
    into.status = 'approved';
  }
  return true;
}

// Merges a row into the row its accepted duplicate issue points at, or the
// row that one was merged into. Rows merged into this one follow it, so there
// is never a chain. Returns every row the merge changed.
function merge(later: FixRow, targetId: string, byId: Map<string, FixRow>): FixRow[] {
  const find = (id: string): FixRow => {
    const found = byId.get(id);
    if (found === undefined) {
      throw new Error(`Row ${later.row.legacyId}: the row to merge into (${id}) is not staged.`);
    }
    return found;
  };
  let into = find(targetId);
  while (into.status === 'merged' && into.mergedIntoId !== null) {
    into = find(into.mergedIntoId);
  }
  if (into === later) {
    throw new Error(`Row ${later.row.legacyId}: it would be merged into itself.`);
  }
  const followers = [...byId.values()]
    .filter((one) => one.mergedIntoId === later.row.id)
    .toSorted((a, b) => byLegacyId(a.row.legacyId, b.row.legacyId));
  later.status = 'merged';
  let filled = false;
  for (const from of [later, ...followers]) {
    from.mergedIntoId = into.row.id;
    if (into.status === 'imported') {
      from.recordId = into.recordId;
    } else {
      filled = fillBlanks(into, from) || filled;
    }
  }
  return [later, ...followers, ...(filled ? [into] : [])];
}

// Applies one needs_fix row's issues in order, column by column, and merges it
// if a duplicate issue was accepted. Returns every row that changed.
function fixRow(
  one: FixRow,
  decide: (row: FixRow, type: string) => Decision,
  byId: Map<string, FixRow>,
  summary: FixSummary,
): FixRow[] {
  const record = one.record;
  if (record === null) {
    return [];
  }
  const waiting = new Set<string | null>();
  let mergeInto: string | null = null;
  for (const issue of one.issues) {
    if (!issue.applied && !issue.rejected && !waiting.has(issue.column)) {
      const decision = decide(one, issue.applied_rule);
      if (decision === 'reject' && isGuess(issue)) {
        issue.rejected = true;
        count(summary.rejected, issue.applied_rule);
      } else if (issue.cleaned !== null && (issue.certain || decision === 'accept')) {
        issue.applied = true;
        count(
          isDuplicate(issue.applied_rule) ? summary.merged : summary.applied,
          issue.applied_rule,
        );
      }
    }
    if (!issue.applied) {
      waiting.add(issue.column);
    } else if (isDuplicate(issue.applied_rule)) {
      mergeInto ??= issue.cleaned;
    } else if (issue.column !== null && issue.cleaned !== null) {
      record[issue.column] = issue.cleaned;
    }
  }
  if (mergeInto !== null) {
    return merge(one, mergeInto, byId);
  }
  one.status = one.issues.every((issue) => issue.applied || issue.rejected)
    ? 'approved'
    : 'needs_fix';
  return [one];
}

// Writes each needs_fix row's certain and accepted fixes into its cleaned
// record, turns down rejected guesses, merges accepted duplicates and approves
// rows with nothing left to fix, clients then experts then projects (PRD 06,
// TASK-034). raw is never changed. With dryRun, saves nothing.
export async function fixRows({
  entity,
  dryRun = false,
  accept = [],
  reject = [],
}: FixOptions): Promise<FixSummary[]> {
  const files = IMPORT_FILES.filter((file) => entity === undefined || file.entity === entity);
  const rows = new Map<ImportEntity, FixRow[]>();
  const byLegacy = new Map<string, FixRow[]>();
  for (const { entity: of } of files) {
    const loaded = (await findRows(of, ALL))
      .map(toFixRow)
      .toSorted((a, b) => byLegacyId(a.row.legacyId, b.row.legacyId));
    rows.set(of, loaded);
    for (const one of loaded) {
      if (one.row.legacyId !== null) {
        byLegacy.set(one.row.legacyId, [...(byLegacy.get(one.row.legacyId) ?? []), one]);
      }
    }
  }
  checkChoices(accept, reject, byLegacy);
  const decide = decider(accept, reject);

  const summaries: FixSummary[] = [];
  for (const importFile of files) {
    const all = rows.get(importFile.entity) ?? [];
    const byId = new Map(all.map((one) => [one.row.id, one]));
    const picked = all.filter((one) => one.row.status === 'needs_fix');
    const summary: FixSummary = {
      entity: importFile.entity,
      rows: picked.length,
      byStatus: {},
      applied: {},
      rejected: {},
      merged: {},
    };
    for (const one of picked) {
      const changed = fixRow(one, decide, byId, summary);
      if (!dryRun && changed.length > 0) {
        await inTransaction(async (db) => {
          for (const row of changed) {
            await updateRow(
              row.row.id,
              {
                status: row.status,
                issues: row.issues,
                cleaned: row.record,
                mergedIntoId: row.mergedIntoId,
                recordId: row.recordId,
              },
              db,
            );
          }
        });
      }
    }
    for (const one of picked) {
      summary.byStatus[one.status] = (summary.byStatus[one.status] ?? 0) + 1;
    }
    logger.info({ ...summary, dryRun }, `Fixed ${importFile.file}`);
    summaries.push(summary);
  }
  return summaries;
}
