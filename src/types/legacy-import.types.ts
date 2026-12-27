import type {
  ClientAccountType,
  ImportEntity,
  ImportRow,
  ImportStatus,
  ProjectStatus,
} from '@prisma/client';

// Types for the old CRM import (scripts/legacy/import, PRD 06, T010).

export { ClientAccountType, ImportEntity, ImportStatus } from '@prisma/client';

// The files of the export, in the order every command handles them.
export const IMPORT_FILES = [
  { entity: 'client', file: 'clients.csv', idColumn: 'client_id' },
  { entity: 'expert', file: 'experts.csv', idColumn: 'expert_id' },
  { entity: 'project', file: 'projects.csv', idColumn: 'project_id' },
] as const satisfies readonly { entity: ImportEntity; file: string; idColumn: string }[];

export type ImportFile = (typeof IMPORT_FILES)[number];

// One thing wrong with a staged row, with its fix if there is one.
export interface ImportIssue {
  column: string | null;
  raw: string | null;
  issue: string;
  cleaned: string | null;
  applied_rule: string;
  // True if the rule has only one possible answer.
  certain: boolean;
  applied: boolean;
  // True if a person turned the guess down with legacy:fix --reject.
  rejected?: boolean;
}

// A CSV line read into values by header name, or the text of a line that
// couldn't be read.
export type CsvLine =
  { line: number; values: Record<string, string> } | { line: number; text: string; error: string };

// A row ready to stage. raw is the values by header name, or the line's text
// if it couldn't be read.
export interface StagedRowInput {
  entity: ImportEntity;
  file: string;
  line: number;
  legacyId: string | null;
  raw: Record<string, string> | string;
  status: ImportStatus;
  issues: ImportIssue[];
}

export interface StageOptions {
  dir: string;
  entity?: ImportEntity;
}

// Rows staged by entity and status, and how many were left as they were.
export interface StageSummary {
  entity: ImportEntity;
  file: string;
  byStatus: Partial<Record<ImportStatus, number>>;
  unchanged: number;
}

// A staged record: its values by column name.
export type ImportRecord = Record<string, string>;

// A value after a rule ran on it, and what the rule found.
export interface RuleResult {
  value: string;
  issues: ImportIssue[];
}

// One role read from the employment text. Dates are YYYY-MM-DD, end is null
// while current. partial is true if a date was filled in from a month or year.
export interface EmploymentRole {
  company: string;
  title: string;
  start: string;
  end: string | null;
  partial: boolean;
}

export interface AnalyseOptions {
  entity?: ImportEntity;
  dryRun?: boolean;
}

// Rows analysed by entity, by the status they got and by issue type.
export interface AnalyseSummary {
  entity: ImportEntity;
  rows: number;
  byStatus: Partial<Record<ImportStatus, number>>;
  byIssue: Record<string, number>;
  // Projects only: the PM users import would create.
  newPms?: NewPm[];
}

// A company's name or one of its aliases, as stored (TASK-033).
export interface KnownCompanyName {
  companyId: number;
  company: string;
  name: string;
  alias: boolean;
}

// Two names whose pg_trgm similarity is at least the set value.
export interface CloseName {
  name: string;
  other: string;
  similarity: number;
}

// One company name written on a row, and where it comes in the run: run
// order of the entity, then old CRM ID.
export interface CompanyMention {
  name: string;
  order: number;
}

// One change to a written company name, applied in order.
export interface CompanyStep {
  rule: 'company_case' | 'company_alias' | 'company_legal' | 'company_spelling';
  from: string;
  to: string;
  certain: boolean;
}

// A user the owning PM may already be.
export interface ImportUser {
  email: string;
  name: string;
  role: string;
}

// A PM user import would create, for an owner email that matches nobody.
export interface NewPm {
  name: string;
  email: string;
}

// A staged row with its values after the value rules, for matching across
// rows. picked is true if this run analyses it.
export interface MatchRow {
  id: string;
  legacyId: string | null;
  values: ImportRecord;
  picked: boolean;
}

// An owner email in the file, in lower case: how it is written most, how many
// projects use it, where it is first seen, and the owner's name there.
export interface FileEmail {
  email: string;
  count: number;
  first: number;
  name: string;
}

// Users and file owner emails, by email in lower case.
export interface OwnerIndex {
  users: Map<string, ImportUser>;
  emails: Map<string, FileEmail>;
}

// Company names in one run with the same key (no case, no legal ending).
export interface CompanyGroup {
  names: string[];
  count: number;
  first: number;
  company: string;
  // True if the company is already in companies or company_aliases.
  known: boolean;
}

export type DuplicateKind = 'duplicate_email' | 'duplicate_phone' | 'duplicate_name';

// An expert row ready to compare: at is its place by old CRM ID; email, phone
// and name are as compared.
export interface DuplicateExpert {
  row: MatchRow;
  at: number;
  email: string;
  phone: string;
  name: string;
  tokens: string[];
}

// A staged row after the value rules: the status and issues it would get, and
// its values. picked is true if this run analyses it.
export interface AnalysedRow {
  row: ImportRow;
  picked: boolean;
  status: ImportStatus;
  issues: ImportIssue[];
  values: ImportRecord;
}

// Every issue type the rules write, for checking legacy:fix --accept and
// --reject (TASK-034). Keep in step with the rules.
export const ISSUE_TYPES = [
  'stage_unreadable_line',
  'stage_no_id',
  'stage_expert_no_email',
  'record_unreadable',
  'required_blank',
  'garbled_text',
  'whitespace',
  'email_invalid',
  'phone_invalid',
  'date_format',
  'date_ambiguous',
  'date_impossible',
  'date_unreadable',
  'created_at_format',
  'created_at_no_zone',
  'created_at_offset',
  'created_at_zone_name',
  'created_at_zone_unknown',
  'created_at_unreadable',
  'rate_format',
  'rate_other_currency',
  'rate_decimals',
  'rate_unreadable',
  'picklist_spelling',
  'picklist_unknown',
  'sectors_none',
  'employment_format',
  'employment_dates',
  'employment_unreadable',
  'company_case',
  'company_alias',
  'company_legal',
  'company_spelling',
  'duplicate_email',
  'duplicate_phone',
  'duplicate_name',
  'missing_client',
  'contact_name',
  'contact_spelling',
  'contact_unknown',
  'owner_email_case',
  'owner_email_close',
  'owner_not_pm',
  'merge_filled',
  'import_client_missing',
  'import_failed',
] as const;

// The types that can be a guess, so --accept and --reject take only these.
export const GUESS_ISSUES = [
  'email_invalid',
  'phone_invalid',
  'date_ambiguous',
  'rate_other_currency',
  'rate_decimals',
  'employment_format',
  'company_spelling',
  'duplicate_email',
  'duplicate_phone',
  'duplicate_name',
  'contact_spelling',
  'owner_email_close',
] as const satisfies readonly (typeof ISSUE_TYPES)[number][];

export const DUPLICATE_ISSUES = [
  'duplicate_email',
  'duplicate_phone',
  'duplicate_name',
] as const satisfies readonly DuplicateKind[];

// One --accept or --reject value: a guess type on every row, or on the row
// with this old CRM ID.
export interface FixChoice {
  legacyId: string | null;
  type: string;
}

export interface FixOptions {
  entity?: ImportEntity;
  dryRun?: boolean;
  accept?: FixChoice[];
  reject?: FixChoice[];
}

// Rows fixed by entity, by the status they got, and the issues applied,
// rejected and merged on by type in this run.
export interface FixSummary {
  entity: ImportEntity;
  rows: number;
  byStatus: Partial<Record<ImportStatus, number>>;
  applied: Record<string, number>;
  rejected: Record<string, number>;
  merged: Record<string, number>;
}

// A row as fix holds it while it works: its record and what will be saved.
// record is null if the row has no set of values by column.
export interface FixRow {
  row: ImportRow;
  record: ImportRecord | null;
  status: ImportStatus;
  issues: ImportIssue[];
  mergedIntoId: string | null;
  recordId: string | null;
}

export interface ImportOptions {
  entity?: ImportEntity;
  // Only rows with this status; clean and approved if not given.
  status?: 'clean' | 'approved';
  dryRun?: boolean;
}

// Rows import picked by entity, by what happened to them.
export interface ImportEntitySummary {
  entity: ImportEntity;
  rows: number;
  imported: number;
  skipped: number;
  failed: number;
}

export interface ImportSummary {
  entities: ImportEntitySummary[];
  companies: number;
  aliases: number;
  users: number;
}

// A company by any of its names in lower case. id is null for one a dry run
// would create.
export type CompanyIds = Map<string, number | null>;

// A user by email in lower case, with their role. id is null for one a dry
// run would create.
export type UserIds = Map<string, { id: string | null; role: string }>;

export interface NewContact {
  name: string;
  email: string;
  phone: string;
  createdAt?: Date;
}

export interface NewClientAccount {
  name: string;
  type: ClientAccountType;
  createdAt?: Date;
  contacts: NewContact[];
}

export interface NewEmployment {
  companyId: number;
  jobTitle: string;
  startDate: Date;
  endDate: Date | null;
}

export interface NewExpert {
  name: string;
  email: string;
  phone: string;
  country: string;
  bio: string;
  hourlyRate: string;
  currency: string;
  termsSignedAt: Date | null;
  conflictCheckPassed: boolean | null;
  complianceRecordedAt: Date;
  createdAt?: Date;
  sectorIds: number[];
  employments: NewEmployment[];
}

export interface NewProject {
  accountId: string;
  mainContactId: string;
  ownerId: string;
  brief: string;
  callBudgetCredits: string;
  status: ProjectStatus;
  createdAt?: Date;
  restrictedCompanyIds: number[];
}

export interface ImportedContact {
  id: string;
  name: string;
}

// A user with their ID, for the owning PM.
export interface ImportUserId {
  id: string;
  email: string;
  role: string;
}

// ground-truth.json from the generator: only the parts the score reads.
export interface GroundTruth {
  people: { id: string; name: string; rowIds: string[] }[];
  companies: { name: string; otherNames: string[] }[];
  defects: {
    file: string;
    rowId: string | null;
    line: number;
    type: string;
    column: string | null;
    reject: boolean;
  }[];
}

// How the import did against the ground truth (legacy:score).
export interface ScoreReport {
  people: { one: number; split: number; mergedWithOthers: number; notImported: number };
  defects: Record<string, { found: number; missed: number }>;
  rejects: { failed: number; notFailed: number; failedWrongly: number };
  companies: { right: number; wrong: number; newCompany: number; notImported: number };
}

// Ground-truth defects that break the whole CSV line, so staging fails the row
// even though the person's data is fine.
export const BROKEN_LINE_DEFECTS: readonly string[] = ['unclosed_quote', 'unescaped_quote'];

// One line of the score report: section, metric and count.
export type ScoreRow = [string, string, number];

// What import keeps between rows: names and IDs it has looked up or created.
export interface ImportContext {
  dryRun: boolean;
  companies: CompanyIds;
  users: UserIds;
  pmRoleId: number | null;
  sectors: Map<string, number>;
  // Client account ID by the client row's old CRM ID, null until imported.
  clients: Map<string, string | null>;
  contacts: Map<string, ImportedContact[]>;
  created: { companies: number; aliases: number; users: number };
}

// What one row adds to the context, kept apart until its save commits.
export interface ImportRowWork {
  companies: CompanyIds;
  users: UserIds;
  contacts: Map<string, ImportedContact[]>;
  created: { companies: number; aliases: number; users: number };
}
