import type { Faker, LocaleDefinition } from '@faker-js/faker';

// Types for the fake old CRM export (scripts/legacy/generator, TASK-027).

export interface LegacySizes {
  experts: number;
  clients: number;
  projects: number;
}

export interface LegacyOptions {
  seed: number;
  sizes: LegacySizes;
  out: string;
}

// A real company. `name` is the main name, the only one the clean files use.
// The other names are used for the name variants (TASK-028).
export interface LegacyCompany {
  name: string;
  legal: string;
  brand?: string;
  abbreviation?: string;
  oldName?: string;
  sector: string;
}

// Where a person is from: their name locale, currency and phone format.
export interface LegacyCountry {
  name: string;
  locale: LocaleDefinition;
  currency: string;
  // Units of the currency per US dollar, roughly, so rates look plausible.
  perUsd: number;
  // Each # becomes a random digit.
  phone: string;
}

// A country with the faker instance that makes its names.
export interface LegacyRegion extends LegacyCountry {
  faker: Faker;
}

export interface LegacyPerson {
  first: string;
  last: string;
  name: string;
  email: string;
  phone: string;
}

// The CSV rows. Every value is text, as it is written to the file; '' is blank.
export interface LegacyExpertRow {
  expert_id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  bio: string;
  hourly_rate: string;
  currency: string;
  sectors: string;
  employment_history: string;
  terms_signed_date: string;
  conflict_check: string;
  created_at: string;
}

export interface LegacyClientRow {
  client_id: string;
  name: string;
  type: string;
  contact_1_name: string;
  contact_1_email: string;
  contact_1_phone: string;
  contact_2_name: string;
  contact_2_email: string;
  contact_2_phone: string;
  contact_3_name: string;
  contact_3_email: string;
  contact_3_phone: string;
  created_at: string;
}

export interface LegacyProjectRow {
  project_id: string;
  client_id: string;
  main_contact: string;
  owner: string;
  owner_email: string;
  brief: string;
  restricted_companies: string;
  call_budget: string;
  status: string;
  created_at: string;
}

export interface LegacyData {
  experts: LegacyExpertRow[];
  clients: LegacyClientRow[];
  projects: LegacyProjectRow[];
}

// The clean data, with each expert's name in parts, keyed by expert ID. The rows
// hold only the full name, which can't be split safely ("Juan Manuel de Vries").
export interface LegacyCleanData extends LegacyData {
  expertNames: Map<string, { first: string; last: string }>;
  owners: LegacyTruthOwner[];
}

// One real person or client, and every row that is really them.
export interface LegacyTruthEntity {
  id: string;
  name: string;
  rowIds: string[];
}

// A PM who owns projects: their real name and email, and the project row IDs
// they own (TASK-030).
export interface LegacyTruthOwner {
  name: string;
  email: string;
  rowIds: string[];
}

// One real company: its main name, and the other names the files use for it.
export interface LegacyTruthCompany {
  name: string;
  otherNames: string[];
}

export type LegacyFile = 'experts.csv' | 'clients.csv' | 'projects.csv';

// The kinds of company name variant.
export type LegacyNameKind = 'legal' | 'brand' | 'abbreviation' | 'misspelling' | 'old_name';

// A defect as it is planted. Its line number is known only once all rows are in
// place. rowId is null if the row has no ID.
export interface LegacyPlantedDefect {
  file: LegacyFile;
  rowId: string | null;
  type: string;
  // The damaged column, and what it held before. For a company name variant,
  // cleanValue is the company's main name, not the whole cell.
  column?: string;
  cleanValue?: string;
  // True if the row can't be saved and should be rejected.
  reject?: boolean;
}

// Damage to a whole line of a CSV file, done when the row is written as text.
export type LegacyLineDamageKind = 'no_id' | 'unclosed_quote' | 'unescaped_quote';

export interface LegacyLineDamage {
  kind: LegacyLineDamageKind;
  column: string;
}

// By file, then by row ID.
export type LegacyLineDamages = Record<LegacyFile, Map<string, LegacyLineDamage>>;

// How people write an amount in a currency, with # for the amount.
export interface LegacyCurrencyStyle {
  symbol: string;
  word: string;
}

// An office that typed records in its own time. names gives what staff there
// call the time zone, by its offset, so summer time is covered.
export interface LegacyOffice {
  timeZone: string;
  names: Record<string, string>;
}

// One way to damage a value. change returns null if it can't apply.
export interface LegacyValueDefect<Row> {
  type: string;
  rate: number;
  columns: (keyof Row & string)[];
  change: (value: string, row: Row) => string | null;
  // True if a row with this defect should be rejected.
  reject?: boolean;
}

export interface LegacyDefect {
  file: LegacyFile;
  rowId: string | null;
  line: number;
  type: string;
  column: string | null;
  cleanValue: string | null;
  reject: boolean;
}

// The data with mess in it, and what is really true about it.
export interface LegacyMessyData {
  data: LegacyData;
  people: LegacyTruthEntity[];
  clients: LegacyTruthEntity[];
  companies: LegacyTruthCompany[];
  owners: LegacyTruthOwner[];
  defects: LegacyPlantedDefect[];
}

export interface LegacyGroundTruth {
  seed: number;
  sizes: LegacySizes;
  people: LegacyTruthEntity[];
  clients: LegacyTruthEntity[];
  companies: LegacyTruthCompany[];
  owners: LegacyTruthOwner[];
  defects: LegacyDefect[];
}
