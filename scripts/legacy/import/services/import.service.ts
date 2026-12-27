import { randomBytes } from 'node:crypto';
import type { ImportRow } from '@prisma/client';
import { fromDateOnly } from '../../../../src/lib/dates.js';
import { logger } from '../../../../src/lib/logger.js';
import { hash } from '../../../../src/lib/password.js';
import { slugify, uniqueSlug } from '../../../../src/lib/slug.js';
import { inTransaction } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import {
  ClientAccountType,
  IMPORT_FILES,
  ImportStatus,
} from '../../../../src/types/legacy-import.types.js';
import { ProjectStatus } from '../../../../src/types/projects.types.js';
import type {
  ImportContext,
  ImportEntity,
  ImportEntitySummary,
  ImportFile,
  ImportIssue,
  ImportOptions,
  ImportRecord,
  ImportRowWork,
  ImportSummary,
  NewContact,
  NewEmployment,
} from '../../../../src/types/legacy-import.types.js';
import { ROLES } from '../../../../src/types/roles.types.js';
import { createClientAccount, findContacts } from '../repositories/clients.repository.js';
import {
  createAlias,
  createCompany,
  findKnownCompanyNames,
  isCompanySlugTaken,
} from '../repositories/companies.repository.js';
import { createExpert } from '../repositories/experts.repository.js';
import { findRows, setMergedRecordId, updateRow } from '../repositories/import-rows.repository.js';
import { createProject } from '../repositories/projects.repository.js';
import { findSectorIds, upsertSectors } from '../repositories/sectors.repository.js';
import { createUser, findRoleId, findUserIds } from '../repositories/users.repository.js';
import { employmentCompanies, restrictedCompanies } from '../rules/companies.js';
import { readStandardRoles } from '../rules/employment.js';
import { noFix } from '../rules/issues.js';
import { byLegacyId, plainName } from '../rules/matching.js';
import { SECTORS } from '../rules/picklists.js';

const ALL = Object.values(ImportStatus);
const PICKED: ImportStatus[] = ['clean', 'approved'];

// Issues import writes. A new run replaces them.
const IMPORT_ISSUES = ['import_client_missing', 'import_failed'];

// Company issues whose old name is kept as an alias (TASK-035).
const ALIAS_RULES = ['company_spelling', 'company_legal'];

const CONTACTS = [1, 2, 3].map((n) => ({
  name: `contact_${n}_name`,
  email: `contact_${n}_email`,
  phone: `contact_${n}_phone`,
}));

const CONFLICT_CHECK: Record<string, boolean | null> = {
  passed: true,
  'not passed': false,
  '': null,
};

function toRecord(value: unknown): ImportRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(value).map(([column, one]) => [column, one == null ? '' : String(one).trim()]),
  );
}

function dateOnly(values: ImportRecord, column: string): Date | null {
  const text = values[column] ?? '';
  if (text === '') {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new Error(`${column} "${text}" is not a YYYY-MM-DD date.`);
  }
  return fromDateOnly(text);
}

// The old created_at, or undefined to leave it to the database when blank.
function createdAt(values: ImportRecord): Date | undefined {
  const text = values.created_at ?? '';
  if (text === '') {
    return undefined;
  }
  const date = new Date(text);
  if (!/Z$/.test(text) || Number.isNaN(date.getTime())) {
    throw new Error(`created_at "${text}" is not a time in UTC.`);
  }
  return date;
}

function amount(values: ImportRecord, column: string): string {
  const text = values[column] ?? '';
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error(`${column} "${text}" is not a number.`);
  }
  return text;
}

function oneOf<T extends string>(values: ImportRecord, column: string, allowed: T[]): T {
  const text = values[column] ?? '';
  if (!(allowed as string[]).includes(text)) {
    throw new Error(`${column} "${text}" is not one of: ${allowed.join(', ')}.`);
  }
  return text as T;
}

function newWork(): ImportRowWork {
  return {
    companies: new Map(),
    users: new Map(),
    contacts: new Map(),
    created: { companies: 0, aliases: 0, users: 0 },
  };
}

function keep(ctx: ImportContext, work: ImportRowWork): void {
  work.companies.forEach((id, name) => ctx.companies.set(name, id));
  work.users.forEach((user, email) => ctx.users.set(email, user));
  work.contacts.forEach((contacts, id) => ctx.contacts.set(id, contacts));
  ctx.created.companies += work.created.companies;
  ctx.created.aliases += work.created.aliases;
  ctx.created.users += work.created.users;
}

function knownCompany(
  name: string,
  ctx: ImportContext,
  work: ImportRowWork,
): number | null | undefined {
  const key = name.toLowerCase();
  return work.companies.has(key) ? work.companies.get(key) : ctx.companies.get(key);
}

// The company with this name or alias, or a new one. Null in a dry run for a
// company it would create.
async function companyId(
  name: string,
  ctx: ImportContext,
  work: ImportRowWork,
  db: Db | null,
): Promise<number | null> {
  const known = knownCompany(name, ctx, work);
  if (known !== undefined) {
    return known;
  }
  let id: number | null = null;
  if (db !== null) {
    const slug = await uniqueSlug(name, (taken) => isCompanySlugTaken(taken, db));
    id = await createCompany(name, slug, db);
  }
  work.companies.set(name.toLowerCase(), id);
  work.created.companies++;
  return id;
}

// Saves each name an applied close spelling or legal name replaced as an alias
// of the company it became. Each company issue changes one name of the list.
async function saveAliases(
  issues: ImportIssue[],
  column: string,
  names: (text: string) => string[],
  finalNames: string[],
  ctx: ImportContext,
  work: ImportRowWork,
  db: Db | null,
): Promise<void> {
  const aliases = new Map<string, string>();
  for (const one of issues) {
    if (one.column !== column || !one.applied || !ALIAS_RULES.includes(one.applied_rule)) {
      continue;
    }
    const [before, after] = [names(one.raw ?? ''), names(one.cleaned ?? '')];
    if (before.length !== after.length || before.length !== finalNames.length) {
      continue;
    }
    before.forEach((name, at) => {
      if (name !== after[at]) {
        aliases.set(name, finalNames[at]);
      }
    });
  }
  for (const [alias, company] of aliases) {
    if (
      alias.toLowerCase() === company.toLowerCase() ||
      knownCompany(alias, ctx, work) !== undefined
    ) {
      continue;
    }
    const id = await companyId(company, ctx, work, db);
    const created = db === null || id === null ? true : await createAlias(id, alias, db);
    work.companies.set(alias.toLowerCase(), id);
    if (created) {
      work.created.aliases++;
    }
  }
}

async function saveClient(
  values: ImportRecord,
  ctx: ImportContext,
  work: ImportRowWork,
  db: Db | null,
  placeholder: string,
): Promise<string> {
  const at = createdAt(values);
  const contacts: NewContact[] = CONTACTS.filter((columns) =>
    Object.values(columns).some((column) => (values[column] ?? '') !== ''),
  ).map((columns) => ({
    name: values[columns.name] ?? '',
    email: values[columns.email] ?? '',
    phone: values[columns.phone] ?? '',
    createdAt: at,
  }));
  const account = {
    name: values.name ?? '',
    type: oneOf(values, 'type', Object.values(ClientAccountType)),
    createdAt: at,
    contacts,
  };
  if (db === null) {
    work.contacts.set(
      placeholder,
      contacts.map(({ name }, n) => ({ id: `${placeholder}:${n}`, name })),
    );
    return placeholder;
  }
  const created = await createClientAccount(account, db);
  work.contacts.set(created.id, created.contacts);
  return created.id;
}

async function saveExpert(
  row: ImportRow,
  values: ImportRecord,
  ctx: ImportContext,
  work: ImportRowWork,
  db: Db | null,
  placeholder: string,
): Promise<string> {
  const text = values.employment_history ?? '';
  const roles = text === '' ? [] : readStandardRoles(text);
  if (roles === null) {
    throw new Error('employment_history can not be read into roles.');
  }
  const employments: NewEmployment[] = [];
  for (const role of roles) {
    employments.push({
      companyId: (await companyId(role.company, ctx, work, db)) ?? 0,
      jobTitle: role.title,
      startDate: fromDateOnly(role.start),
      endDate: role.end === null ? null : fromDateOnly(role.end),
    });
  }
  await saveAliases(
    row.issues as unknown as ImportIssue[],
    'employment_history',
    employmentCompanies,
    roles.map(({ company }) => company),
    ctx,
    work,
    db,
  );
  const sectorIds = (values.sectors ?? '')
    .split(';')
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .map((name) => {
      const id = ctx.sectors.get(name);
      if (id === undefined) {
        throw new Error(`Unknown sector "${name}".`);
      }
      return id;
    });
  const conflict = values.conflict_check ?? '';
  if (!Object.hasOwn(CONFLICT_CHECK, conflict)) {
    throw new Error(`conflict_check "${conflict}" is not passed, not passed or blank.`);
  }
  const expert = {
    name: values.name ?? '',
    email: values.email ?? '',
    phone: values.phone ?? '',
    country: values.country ?? '',
    bio: values.bio ?? '',
    hourlyRate: amount(values, 'hourly_rate'),
    currency: values.currency ?? '',
    termsSignedAt: dateOnly(values, 'terms_signed_date'),
    conflictCheckPassed: CONFLICT_CHECK[conflict],
    complianceRecordedAt: new Date(),
    createdAt: createdAt(values),
    sectorIds,
    employments,
  };
  return db === null ? placeholder : createExpert(expert, db);
}

// The owning PM: the user with this email, or a new PM user with a random
// password nobody sees.
async function ownerId(
  values: ImportRecord,
  ctx: ImportContext,
  work: ImportRowWork,
  db: Db | null,
): Promise<string> {
  const email = values.owner_email ?? '';
  const key = email.toLowerCase();
  const user = work.users.get(key) ?? ctx.users.get(key);
  if (user !== undefined) {
    if (user.role !== ROLES.PM) {
      throw new Error(`The owner's email belongs to a user who is a ${user.role}, not a PM.`);
    }
    return user.id ?? '';
  }
  if (email === '') {
    throw new Error("The owner's email is blank.");
  }
  if (ctx.pmRoleId === null) {
    throw new Error('There is no PM role. Run the seeder first.');
  }
  let id: string | null = null;
  if (db !== null) {
    const passwordHash = await hash(randomBytes(32).toString('base64url'));
    id = await createUser(
      { email, name: values.owner ?? '', roleId: ctx.pmRoleId, passwordHash },
      db,
    );
  }
  work.users.set(key, { id, role: ROLES.PM });
  work.created.users++;
  return id ?? '';
}

async function saveProject(
  row: ImportRow,
  values: ImportRecord,
  accountId: string,
  ctx: ImportContext,
  work: ImportRowWork,
  db: Db | null,
  placeholder: string,
): Promise<string> {
  let contacts = ctx.contacts.get(accountId);
  if (contacts === undefined) {
    contacts = await findContacts(accountId);
    work.contacts.set(accountId, contacts);
  }
  const wanted = plainName(values.main_contact ?? '');
  const contact = contacts.find(({ name }) => plainName(name) === wanted);
  if (contact === undefined) {
    throw new Error("The main contact is not one of the client's contacts.");
  }
  const owner = await ownerId(values, ctx, work, db);
  const names = restrictedCompanies(values.restricted_companies ?? '');
  const restrictedCompanyIds: number[] = [];
  for (const name of names) {
    restrictedCompanyIds.push((await companyId(name, ctx, work, db)) ?? 0);
  }
  await saveAliases(
    row.issues as unknown as ImportIssue[],
    'restricted_companies',
    restrictedCompanies,
    names,
    ctx,
    work,
    db,
  );
  const project = {
    accountId,
    mainContactId: contact.id,
    ownerId: owner,
    brief: values.brief ?? '',
    callBudgetCredits: amount(values, 'call_budget'),
    status: oneOf(values, 'status', Object.values(ProjectStatus)),
    createdAt: createdAt(values),
    restrictedCompanyIds: [...new Set(restrictedCompanyIds)],
  };
  return db === null ? placeholder : createProject(project, db);
}

// Saves one row's record and marks the row imported, with every row merged
// into it, in one transaction. A project whose client isn't imported yet is
// skipped. A failed save keeps the row's status and gets an issue.
async function importRow(
  importFile: ImportFile,
  row: ImportRow,
  ctx: ImportContext,
): Promise<'imported' | 'skipped' | 'failed'> {
  const issues = (row.issues as unknown as ImportIssue[]).filter(
    ({ applied_rule }) => !IMPORT_ISSUES.includes(applied_rule),
  );
  const values = toRecord(row.cleaned ?? row.raw);
  const fail = async (issue: ImportIssue): Promise<void> => {
    if (!ctx.dryRun) {
      await updateRow(row.id, { issues: [...issues, issue] });
    }
  };
  if (values === null) {
    await fail(noFix(null, null, 'The record is not a set of values by column.', 'import_failed'));
    return 'failed';
  }
  let accountId: string | null = null;
  if (importFile.entity === 'project') {
    const clientId = values.client_id ?? '';
    accountId = ctx.clients.get(clientId) ?? null;
    if (accountId === null) {
      await fail(
        noFix(
          'client_id',
          clientId,
          'The client is not imported yet, so the project waits for the next run.',
          'import_client_missing',
        ),
      );
      return 'skipped';
    }
  }
  const placeholder = `dry-run:${row.id}`;
  const work = newWork();
  const save = (db: Db | null): Promise<string> => {
    if (importFile.entity === 'client') {
      return saveClient(values, ctx, work, db, placeholder);
    }
    if (importFile.entity === 'expert') {
      return saveExpert(row, values, ctx, work, db, placeholder);
    }
    return saveProject(row, values, accountId ?? '', ctx, work, db, placeholder);
  };
  let recordId: string;
  try {
    recordId = ctx.dryRun
      ? await save(null)
      : await inTransaction(async (db) => {
          const id = await save(db);
          await updateRow(row.id, { status: 'imported', issues, recordId: id }, db);
          await setMergedRecordId(row.id, id, db);
          return id;
        });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await fail(noFix(null, null, `The save failed: ${message}`, 'import_failed'));
    return 'failed';
  }
  keep(ctx, work);
  if (importFile.entity === 'client' && row.legacyId !== null) {
    ctx.clients.set(row.legacyId, recordId);
  }
  return 'imported';
}

async function loadContext(entities: Set<ImportEntity>, dryRun: boolean): Promise<ImportContext> {
  const companies = new Map<string, number | null>();
  for (const { name, companyId: id } of await findKnownCompanyNames()) {
    if (!companies.has(name.toLowerCase())) {
      companies.set(name.toLowerCase(), id);
    }
  }
  const users = new Map(
    (await findUserIds()).map(({ id, email, role }) => [
      email.toLowerCase(),
      { id: id as string | null, role },
    ]),
  );
  const clients = new Map<string, string | null>();
  if (entities.has('project')) {
    for (const row of await findRows('client', ALL)) {
      if (row.legacyId !== null) {
        clients.set(row.legacyId, row.recordId);
      }
    }
  }
  let sectors = new Map<string, number>();
  if (entities.has('expert')) {
    const canonical = Object.keys(SECTORS).map((name) => ({ name, slug: slugify(name) }));
    sectors = dryRun ? await findSectorIds() : await upsertSectors(canonical);
    for (const { name } of canonical) {
      if (!sectors.has(name)) {
        sectors.set(name, 0);
      }
    }
  }
  return {
    dryRun,
    companies,
    users,
    pmRoleId: entities.has('project') ? await findRoleId(ROLES.PM) : null,
    sectors,
    clients,
    contacts: new Map(),
    created: { companies: 0, aliases: 0, users: 0 },
  };
}

// Saves clean and approved rows into the real tables, clients then experts
// then projects (PRD 06, TASK-035). With dryRun, saves nothing.
export async function importRows({
  entity,
  status,
  dryRun = false,
}: ImportOptions): Promise<ImportSummary> {
  const files = IMPORT_FILES.filter((file) => entity === undefined || file.entity === entity);
  const statuses = status === undefined ? PICKED : [status];
  const ctx = await loadContext(new Set(files.map((file) => file.entity)), dryRun);

  const entities: ImportEntitySummary[] = [];
  for (const importFile of files) {
    const rows = (await findRows(importFile.entity, statuses)).toSorted((a, b) =>
      byLegacyId(a.legacyId, b.legacyId),
    );
    const summary: ImportEntitySummary = {
      entity: importFile.entity,
      rows: rows.length,
      imported: 0,
      skipped: 0,
      failed: 0,
    };
    for (const row of rows) {
      summary[await importRow(importFile, row, ctx)]++;
    }
    logger.info({ ...summary, dryRun }, `Imported ${importFile.file}`);
    entities.push(summary);
  }
  const result = { entities, ...ctx.created };
  logger.info(
    { companies: result.companies, aliases: result.aliases, users: result.users, dryRun },
    'Import created',
  );
  return result;
}
