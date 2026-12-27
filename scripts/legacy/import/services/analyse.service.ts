import { logger } from '../../../../src/lib/logger.js';
import { IMPORT_FILES, ImportStatus } from '../../../../src/types/legacy-import.types.js';
import type {
  AnalyseOptions,
  AnalyseSummary,
  AnalysedRow,
  CompanyMention,
  ImportEntity,
  ImportFile,
  ImportIssue,
  ImportRecord,
  MatchRow,
  NewPm,
  RuleResult,
} from '../../../../src/types/legacy-import.types.js';
import { findCloseNames, findKnownCompanyNames } from '../repositories/companies.repository.js';
import { findRows, updateRow } from '../repositories/import-rows.repository.js';
import { findUsers } from '../repositories/users.repository.js';
import { analyseRecord } from '../rules/analyse-row.js';
import {
  COMPANY_SIMILARITY,
  checkEmploymentCompanies,
  checkRestrictedCompanies,
  employmentCompanies,
  matchCompanies,
  restrictedCompanies,
  withoutLegalEnding,
} from '../rules/companies.js';
import { findDuplicates } from '../rules/duplicates.js';
import { byLegacyId } from '../rules/matching.js';
import { checkClient, checkMainContact, checkOwner, ownerIndex } from '../rules/project-links.js';

// Rows analyse picks. Failed rows only once someone has set their cleaned
// record.
const PICKED: ImportStatus[] = ['staged', 'clean', 'needs_fix', 'failed'];
const ALL = Object.values(ImportStatus);

// Every row of an entity after the value rules. Rows this run doesn't pick
// are kept for matching only.
async function analyseEntity(importFile: ImportFile): Promise<AnalysedRow[]> {
  const rows = await findRows(importFile.entity, ALL);
  return rows
    .map((row) => {
      const picked =
        PICKED.includes(row.status) && (row.status !== 'failed' || row.cleaned !== null);
      const result = analyseRecord(importFile, row.cleaned ?? row.raw);
      return picked
        ? { row, picked, ...result }
        : { row, picked, status: row.status, issues: [], values: result.values };
    })
    .toSorted((a, b) => byLegacyId(a.row.legacyId, b.row.legacyId));
}

function usable(rows: AnalysedRow[]): AnalysedRow[] {
  return rows.filter(({ status }) => status !== 'failed');
}

function matchRow({ row, values, picked }: AnalysedRow): MatchRow {
  return { id: row.id, legacyId: row.legacyId, values, picked };
}

// Runs a rule on a picked row's column, keeping its value and issues.
function apply(one: AnalysedRow, column: string, rule: (value: string) => RuleResult): void {
  const result = rule(one.values[column] ?? '');
  one.values[column] = result.value;
  one.issues.push(...result.issues);
}

function addIssues(one: AnalysedRow, issues: ImportIssue[] | undefined): void {
  one.issues.push(...(issues ?? []));
}

// Company names on experts and projects, matched across the run (TASK-033).
async function matchCompanyNames(experts: AnalysedRow[], projects: AnalysedRow[]): Promise<void> {
  const mentions: CompanyMention[] = [];
  const names = (one: AnalysedRow, column: string) =>
    column === 'employment_history'
      ? employmentCompanies(one.values[column] ?? '')
      : restrictedCompanies(one.values[column] ?? '');
  const lists: [AnalysedRow[], string][] = [
    [experts, 'employment_history'],
    [projects, 'restricted_companies'],
  ];
  for (const [rows, column] of lists) {
    for (const one of rows) {
      for (const name of names(one, column)) {
        mentions.push({ name, order: mentions.length });
      }
    }
  }
  if (mentions.length === 0) {
    return;
  }
  const known = await findKnownCompanyNames();
  const runNames = [...new Set(mentions.map(({ name }) => withoutLegalEnding(name)))];
  const others = [...new Set([...runNames, ...known.map(({ name }) => withoutLegalEnding(name))])];
  const close = await findCloseNames(runNames, others, COMPANY_SIMILARITY);
  const steps = matchCompanies(mentions, known, close);
  for (const one of experts) {
    apply(one, 'employment_history', (value) =>
      checkEmploymentCompanies('employment_history', value, steps),
    );
  }
  for (const one of projects) {
    apply(one, 'restricted_companies', (value) =>
      checkRestrictedCompanies('restricted_companies', value, steps),
    );
  }
}

// Each project's client, main contact and owning PM. Returns the PM users
// import would create.
async function matchProjectLinks(
  projects: AnalysedRow[],
  allProjects: AnalysedRow[],
  clients: AnalysedRow[],
): Promise<NewPm[]> {
  const clientsById = new Map<string, ImportRecord>(
    clients.flatMap(({ row, values }) => (row.legacyId === null ? [] : [[row.legacyId, values]])),
  );
  const index = ownerIndex(await findUsers(), allProjects.map(matchRow));
  const newPms = new Map<string, NewPm>();
  for (const one of projects) {
    const { client, issues } = checkClient(one.values, clientsById);
    addIssues(one, issues);
    if (client !== null) {
      addIssues(one, checkMainContact(one.values, client));
    }
    const owner = checkOwner(one.values, index);
    addIssues(one, owner.issues);
    if (owner.newPm !== null) {
      newPms.set(owner.newPm.email.toLowerCase(), owner.newPm);
    }
  }
  return [...newPms.values()];
}

// Checks every value on each staged row, then matches rows against each other
// and existing records, and writes their issues, clients then experts then
// projects (PRD 06, TASK-032, TASK-033). With dryRun, saves nothing.
export async function analyseRows({
  entity,
  dryRun = false,
}: AnalyseOptions): Promise<AnalyseSummary[]> {
  const files = IMPORT_FILES.filter((file) => entity === undefined || file.entity === entity);
  const wanted = new Set<ImportEntity>(files.map((file) => file.entity));
  const needed = new Set<ImportEntity>(wanted);
  if (wanted.has('project')) {
    needed.add('client');
  }
  const rows: Partial<Record<ImportEntity, AnalysedRow[]>> = {};
  for (const importFile of IMPORT_FILES.filter((file) => needed.has(file.entity))) {
    rows[importFile.entity] = await analyseEntity(importFile);
  }
  const picked = (of: ImportEntity) =>
    wanted.has(of) ? usable(rows[of] ?? []).filter((one) => one.picked) : [];

  const [experts, projects] = [picked('expert'), picked('project')];
  await matchCompanyNames(experts, projects);
  const duplicates = findDuplicates(usable(rows.expert ?? []).map(matchRow));
  for (const one of experts) {
    addIssues(one, duplicates.get(one.row.id));
  }
  const newPms = wanted.has('project')
    ? await matchProjectLinks(projects, usable(rows.project ?? []), usable(rows.client ?? []))
    : [];

  const summaries: AnalyseSummary[] = [];
  for (const importFile of files) {
    const analysed = (rows[importFile.entity] ?? []).filter((one) => one.picked);
    const summary: AnalyseSummary = {
      entity: importFile.entity,
      rows: analysed.length,
      byStatus: {},
      byIssue: {},
      ...(importFile.entity === 'project' && { newPms }),
    };
    for (const one of analysed) {
      const status =
        one.status === 'failed' ? 'failed' : one.issues.length > 0 ? 'needs_fix' : 'clean';
      summary.byStatus[status] = (summary.byStatus[status] ?? 0) + 1;
      for (const { applied_rule } of one.issues) {
        summary.byIssue[applied_rule] = (summary.byIssue[applied_rule] ?? 0) + 1;
      }
      if (!dryRun) {
        await updateRow(one.row.id, { status, issues: one.issues });
      }
    }
    const { newPms: created, ...counts } = summary;
    logger.info({ ...counts, newPms: created?.length, dryRun }, `Analysed ${importFile.file}`);
    summaries.push(summary);
  }
  return summaries;
}
