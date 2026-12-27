import type { EmploymentRole, RuleResult } from '../../../../src/types/legacy-import.types.js';
import { dateOf, monthNumber } from './dates.js';
import { issue, noFix } from './issues.js';

// Words for a role that hasn't ended.
const CURRENT = ['present', 'current', 'now', 'today', ''];

type RoleDate = { date: string | null; partial: boolean } | null;

// A start or end date: a full date, a month and year, or a year. A month or a
// year fills in the first day. Returns null if it can't be read, and a null
// date for a role that hasn't ended.
export function roleDate(text: string, canBeCurrent: boolean): RoleDate {
  const value = text.trim();
  if (CURRENT.includes(value.toLowerCase())) {
    return canBeCurrent ? { date: null, partial: false } : null;
  }
  let match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const date = dateOf(Number(match[1]), Number(match[2]), Number(match[3]));
    return date === null ? null : { date, partial: false };
  }
  match = value.match(/^(\d{1,2}) (\p{L}+)\.? (\d{4})$/u);
  if (match) {
    const month = monthNumber(match[2]);
    const date = month === null ? null : dateOf(Number(match[3]), month, Number(match[1]));
    return date === null ? null : { date, partial: false };
  }
  match = value.match(/^(\p{L}+)\.? (\d{4})$/u) ?? value.match(/^(\d{1,2})\/(\d{4})$/);
  if (match) {
    const month = /^\d+$/.test(match[1]) ? Number(match[1]) : monthNumber(match[1]);
    const date = month === null ? null : dateOf(Number(match[2]), month, 1);
    return date === null ? null : { date, partial: true };
  }
  match = value.match(/^(\d{4})$/);
  return match ? { date: `${match[1]}-01-01`, partial: true } : null;
}

function role(company: string, title: string, start: string, end: string): EmploymentRole | null {
  const from = roleDate(start, false);
  const to = roleDate(end, true);
  if (from === null || to === null || company.trim() === '' || title.trim() === '') {
    return null;
  }
  return {
    company: company.trim(),
    title: title.trim(),
    start: from.date as string,
    end: to.date,
    partial: from.partial || to.partial,
  };
}

// Each way the old CRM's users wrote the roles: how roles are separated, and
// how one role reads.
const STYLES: { split: string; read: (text: string) => EmploymentRole | null }[] = [
  // "2019-03-04 to present: Head of Sales at BMW", the standard way.
  {
    split: '; ',
    read: (text) => {
      const match = text.match(/^(.+?) to (.+?): (.+?) at (.+)$/);
      return match && role(match[4], match[3], match[1], match[2]);
    },
  },
  // "Head of Sales, BMW (Mar 2019 - current)"
  {
    split: ' / ',
    read: (text) => {
      const match = text.match(/^(.+?), (.+) \((.+?) - (.*?)\)$/);
      return match && role(match[2], match[1], match[3], match[4]);
    },
  },
  // "BMW: Head of Sales 03/2019-"
  {
    split: ' | ',
    read: (text) => {
      const match = text.match(/^(.+?): (.+) (\S+?)-(\S*)$/);
      return match && role(match[1], match[2], match[3], match[4]);
    },
  },
  // "Head of Sales @ BMW 2019-now"
  {
    split: ', ',
    read: (text) => {
      const match = text.match(/^(.+?) @ (.+) (\S+?)-(\S+)$/);
      return match && role(match[2], match[1], match[3], match[4]);
    },
  },
];

// Splits text into roles. A company name may hold the separator ("Banco
// Santander, S.A."), so a piece that doesn't read joins the next one.
function readRoles(text: string, style: (typeof STYLES)[number]): EmploymentRole[] | null {
  const pieces = text.split(style.split);
  const roles: EmploymentRole[] = [];
  let pending = '';
  for (const piece of pieces) {
    pending = pending === '' ? piece : `${pending}${style.split}${piece}`;
    const read = style.read(pending);
    if (read !== null) {
      roles.push(read);
      pending = '';
    }
  }
  return pending === '' && roles.length > 0 ? roles : null;
}

// The roles of an employment text written the standard way, or null.
export function readStandardRoles(text: string): EmploymentRole[] | null {
  return text === '' ? null : readRoles(text, STYLES[0]);
}

export function writeRoles(roles: EmploymentRole[]): string {
  return roles
    .map(
      ({ start, end, title, company }) => `${start} to ${end ?? 'present'}: ${title} at ${company}`,
    )
    .join('; ');
}

// The employment text, in any of the styles above. In another style, the fix
// is the standard text, newest role first. It is certain only when every date
// was a full date.
export function checkEmployment(column: string, raw: string): RuleResult {
  if (raw === '') {
    return { value: raw, issues: [] };
  }
  for (const [at, style] of STYLES.entries()) {
    const roles = readRoles(raw, style);
    if (roles === null) {
      continue;
    }
    const backwards = roles.find(({ start, end }) => end !== null && end < start);
    if (backwards) {
      return {
        value: raw,
        issues: [
          noFix(
            column,
            raw,
            `The role "${backwards.title} at ${backwards.company}" ends before it starts.`,
            'employment_dates',
          ),
        ],
      };
    }
    // The standard way keeps its own order.
    const value =
      at === 0
        ? writeRoles(roles)
        : writeRoles(roles.toSorted((a, b) => b.start.localeCompare(a.start)));
    if (value === raw) {
      return { value, issues: [] };
    }
    const partial = roles.some((one) => one.partial);
    return {
      value,
      issues: [
        issue(
          column,
          raw,
          partial
            ? 'The employment is written another way, and some dates give only a month or year.'
            : 'The employment is written another way.',
          'employment_format',
          value,
          !partial,
        ),
      ],
    };
  }
  return {
    value: raw,
    issues: [
      noFix(
        column,
        raw,
        'The employment text can not be read into roles.',
        'employment_unreadable',
      ),
    ],
  };
}
