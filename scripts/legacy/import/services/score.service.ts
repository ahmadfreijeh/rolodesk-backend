import { BROKEN_LINE_DEFECTS, ImportStatus } from '../../../../src/types/legacy-import.types.js';
import type { GroundTruth, ScoreReport } from '../../../../src/types/legacy-import.types.js';
import { findKnownCompanyNames } from '../repositories/companies.repository.js';
import { findRows } from '../repositories/import-rows.repository.js';

const ALL = Object.values(ImportStatus);

// Compares import_rows and the companies with the generator's ground truth
// (PRD 06, TASK-035). Reads only.
export async function scoreImport(truth: GroundTruth): Promise<ScoreReport> {
  const rows = [
    ...(await findRows('client', ALL)),
    ...(await findRows('expert', ALL)),
    ...(await findRows('project', ALL)),
  ];
  // A row by file and old CRM ID, or by file and line when it has none.
  const byKey = new Map(
    rows.map((row) => [
      row.legacyId === null ? `${row.file}#${row.line}` : `${row.file}:${row.legacyId}`,
      row,
    ]),
  );
  const experts = new Map(
    rows.filter(({ entity }) => entity === 'expert').map((row) => [row.legacyId, row]),
  );

  // People: the experts each ground-truth person became.
  const people = { one: 0, split: 0, mergedWithOthers: 0, notImported: 0 };
  const records = truth.people.map(({ id, rowIds }) => ({
    id,
    records: new Set(
      rowIds.flatMap((rowId) => {
        const recordId = experts.get(rowId)?.recordId;
        return recordId == null ? [] : [recordId];
      }),
    ),
  }));
  const owners = new Map<string, Set<string>>();
  for (const { id, records: ids } of records) {
    ids.forEach((recordId) => owners.set(recordId, (owners.get(recordId) ?? new Set()).add(id)));
  }
  for (const { records: ids } of records) {
    const [first] = ids;
    if (first === undefined) {
      people.notImported++;
    } else if (ids.size > 1) {
      people.split++;
    } else if ((owners.get(first)?.size ?? 0) > 1) {
      people.mergedWithOthers++;
    } else {
      people.one++;
    }
  }

  // Defects: found if the row has an issue on the same column, or, on a failed
  // row, one on the whole row (a line that can't be read).
  const defects: ScoreReport['defects'] = {};
  const rejected = new Set<string>();
  const rejects = { failed: 0, notFailed: 0, failedWrongly: 0 };
  for (const defect of truth.defects) {
    const key =
      defect.rowId === null ? `${defect.file}#${defect.line}` : `${defect.file}:${defect.rowId}`;
    const row = byKey.get(key);
    const issues = (row?.issues ?? []) as { column: string | null }[];
    const found = issues.some(
      ({ column }) =>
        defect.column === null ||
        column === defect.column ||
        (column === null && row?.status === 'failed'),
    );
    const counts = (defects[defect.type] ??= { found: 0, missed: 0 });
    counts[found ? 'found' : 'missed']++;
    if ((defect.reject || BROKEN_LINE_DEFECTS.includes(defect.type)) && !rejected.has(key)) {
      rejected.add(key);
      rejects[row?.status === 'failed' ? 'failed' : 'notFailed']++;
    }
  }
  for (const [key, row] of byKey) {
    if (row.status === 'failed' && !rejected.has(key)) {
      rejects.failedWrongly++;
    }
  }

  // Company names: each other name of a company, and the company it now means.
  const names = new Map<string, number>();
  for (const { name, companyId } of await findKnownCompanyNames()) {
    if (!names.has(name.toLowerCase())) {
      names.set(name.toLowerCase(), companyId);
    }
  }
  const mainIds = truth.companies.map(({ name }) => names.get(name.toLowerCase()));
  const companies = { right: 0, wrong: 0, newCompany: 0, notImported: 0 };
  truth.companies.forEach(({ otherNames }, at) => {
    for (const other of otherNames) {
      const id = names.get(other.toLowerCase());
      if (id === undefined) {
        companies.notImported++;
      } else if (id === mainIds[at]) {
        companies.right++;
      } else if (mainIds.includes(id)) {
        companies.wrong++;
      } else {
        companies.newCompany++;
      }
    }
  });

  return { people, defects, rejects, companies };
}
