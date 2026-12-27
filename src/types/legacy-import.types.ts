import type { ImportEntity, ImportRow, ImportStatus } from '@prisma/client';

// Types for the old CRM import (scripts/legacy/import, PRD 06, T010).

export { ImportEntity, ImportStatus } from '@prisma/client';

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
