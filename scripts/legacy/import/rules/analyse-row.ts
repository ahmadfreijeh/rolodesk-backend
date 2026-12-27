import type {
  ImportFile,
  ImportIssue,
  ImportRecord,
  ImportStatus,
  RuleResult,
} from '../../../../src/types/legacy-import.types.js';
import { checkEmail, checkPhone } from './contacts.js';
import { checkCreatedAt, checkDate } from './dates.js';
import { checkEmployment } from './employment.js';
import { noFix } from './issues.js';
import {
  CLIENT_TYPES,
  COUNTRIES,
  PROJECT_STATUSES,
  checkPicklist,
  checkSectors,
  pick,
} from './picklists.js';
import { checkRate } from './rates.js';
import { checkText } from './text.js';
import { unusable } from './stage-row.js';

const CONTACTS = [1, 2, 3].map((n) => ({
  name: `contact_${n}_name`,
  email: `contact_${n}_email`,
  phone: `contact_${n}_phone`,
}));

// Runs rules on a record's values, keeping the value each rule leaves for the
// next one, and every issue found.
function checker(record: ImportRecord) {
  const values: ImportRecord = { ...record };
  const issues: ImportIssue[] = [];
  return {
    values,
    issues,
    run(column: string, rule: (value: string) => RuleResult): void {
      const result = rule(values[column] ?? '');
      values[column] = result.value;
      issues.push(...result.issues);
    },
    required(column: string, what: string): void {
      if ((values[column] ?? '') === '') {
        issues.push(noFix(column, record[column] ?? '', `${what} is blank.`, 'required_blank'));
      }
    },
  };
}

function checkClient(check: ReturnType<typeof checker>): void {
  check.run('type', (value) => checkPicklist('type', value, CLIENT_TYPES));
  for (const { name, email, phone } of CONTACTS) {
    // A contact is there if any of its values is.
    if ([name, email, phone].every((column) => check.values[column] === '')) {
      continue;
    }
    check.required(name, "The contact's name");
    check.required(email, "The contact's email");
    check.required(phone, "The contact's phone");
    check.run(email, (value) => checkEmail(email, value));
    check.run(phone, (value) => checkPhone(phone, value));
  }
}

function checkExpert(check: ReturnType<typeof checker>): void {
  check.required('name', "The expert's name");
  check.required('phone', "The expert's phone");
  check.required('hourly_rate', 'The rate');
  check.required('currency', 'The currency');
  check.run('email', (value) => checkEmail('email', value));
  check.run('phone', (value) => checkPhone('phone', value));
  check.run('country', (value) => checkPicklist('country', value, COUNTRIES));
  check.run('hourly_rate', (value) => checkRate('hourly_rate', value, check.values.currency ?? ''));
  check.run('sectors', (value) => checkSectors('sectors', value));
  check.run('employment_history', (value) => checkEmployment('employment_history', value));
  check.run('terms_signed_date', (value) =>
    checkDate('terms_signed_date', value, pick(COUNTRIES, check.values.country ?? '')),
  );
}

function checkProject(check: ReturnType<typeof checker>): void {
  check.required('call_budget', 'The call budget');
  check.run('status', (value) => checkPicklist('status', value, PROJECT_STATUSES));
}

const BY_ENTITY = { client: checkClient, expert: checkExpert, project: checkProject };

// Checks every value on one record (TASK-032). A record that can't be used at
// all stays failed. Otherwise it is clean with no issues, or needs a fix.
// values are the record's values after the rules, for matching (TASK-033).
export function analyseRecord(
  importFile: ImportFile,
  record: unknown,
): { status: ImportStatus; issues: ImportIssue[]; values: ImportRecord } {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return {
      status: 'failed',
      issues: [
        noFix(null, null, 'The record is not a set of values by column.', 'record_unreadable'),
      ],
      values: {},
    };
  }
  const values = Object.fromEntries(
    Object.entries(record).map(([column, value]) => [column, value == null ? '' : String(value)]),
  );
  const failures = unusable(importFile, values);
  if (failures.length > 0) {
    return { status: 'failed', issues: failures, values };
  }

  const check = checker(values);
  for (const column of Object.keys(values)) {
    check.run(column, (value) => checkText(column, value));
  }
  check.run('created_at', (value) => checkCreatedAt('created_at', value));
  BY_ENTITY[importFile.entity](check);
  return {
    status: check.issues.length > 0 ? 'needs_fix' : 'clean',
    issues: check.issues,
    values: check.values,
  };
}
