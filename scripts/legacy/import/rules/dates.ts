import type { RuleResult } from '../../../../src/types/legacy-import.types.js';
import { issue, noFix } from './issues.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Countries that write the month first.
const MONTH_FIRST = ['United States', 'Canada'];

// Time zone names the old CRM's offices used, by their offset.
export const ZONE_OFFSETS: Record<string, string> = {
  UTC: '+00:00',
  GMT: '+00:00',
  BST: '+01:00',
  CET: '+01:00',
  CEST: '+02:00',
  EST: '-05:00',
  EDT: '-04:00',
  GST: '+04:00',
  SGT: '+08:00',
};

// YYYY-MM-DD, or null if there is no such day.
export function dateOf(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

// The number of a month written as a name: 'Mar' or 'March' → 3.
export function monthNumber(name: string): number | null {
  const at = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  const full = new Date(Date.UTC(2000, at, 1)).toLocaleString('en', {
    month: 'long',
    timeZone: 'UTC',
  });
  return at === -1 || !full.toLowerCase().startsWith(name.toLowerCase()) ? null : at + 1;
}

// A calendar date, such as terms_signed_date. The country says which order a
// slash date with two possible months is in. A blank date is left alone.
export function checkDate(column: string, raw: string, country: string | null): RuleResult {
  const keep = { value: raw, issues: [] };
  if (raw === '') {
    return keep;
  }
  const impossible = {
    value: raw,
    issues: [noFix(column, raw, 'There is no such date.', 'date_impossible')],
  };
  const certain = (value: string | null) =>
    value === null
      ? impossible
      : {
          value,
          issues: [
            issue(column, raw, 'The date is in another format.', 'date_format', value, true),
          ],
        };

  let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return dateOf(Number(match[1]), Number(match[2]), Number(match[3])) === null
      ? impossible
      : keep;
  }
  match = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (match) {
    return certain(dateOf(Number(match[1]), Number(match[2]), Number(match[3])));
  }
  match = raw.match(/^(\d{1,2}) (\p{L}+)\.? (\d{4})$/u);
  if (match && monthNumber(match[2]) !== null) {
    return certain(dateOf(Number(match[3]), monthNumber(match[2]) as number, Number(match[1])));
  }
  match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    const [first, second, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (first > 12 || second > 12 || first === second) {
      return certain(first > 12 ? dateOf(year, second, first) : dateOf(year, first, second));
    }
    const monthFirst = country !== null && MONTH_FIRST.includes(country);
    const value = monthFirst ? dateOf(year, first, second) : dateOf(year, second, first);
    const order = monthFirst ? 'month first' : 'day first';
    return {
      value: value ?? raw,
      issues: [
        issue(
          column,
          raw,
          `The date can be read two ways. Suggested ${order}, as usual in ${country ?? 'most countries'}.`,
          'date_ambiguous',
          value,
          false,
        ),
      ],
    };
  }
  return {
    value: raw,
    issues: [noFix(column, raw, 'The date can not be read.', 'date_unreadable')],
  };
}

// created_at, saved in UTC as YYYY-MM-DDTHH:MM:SSZ. An offset or zone name is
// converted. With no zone it is read as UTC, and that is written down too.
export function checkCreatedAt(column: string, raw: string): RuleResult {
  if (raw === '') {
    return { value: raw, issues: [] };
  }
  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2}|\p{L}+)?$/u,
  );
  const unreadable = {
    value: raw,
    issues: [noFix(column, raw, 'The time can not be read.', 'created_at_unreadable')],
  };
  if (!match) {
    return unreadable;
  }
  const [, year, month, day, hours, minutes, seconds, zone] = match;
  if (
    dateOf(Number(year), Number(month), Number(day)) === null ||
    Number(hours) > 23 ||
    Number(minutes) > 59 ||
    Number(seconds) > 59
  ) {
    return unreadable;
  }

  const local = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
  const inUtc = (offset: string) => `${new Date(`${local}${offset}`).toISOString().slice(0, 19)}Z`;

  if (zone === 'Z') {
    const value = `${local}Z`;
    return value === raw
      ? { value, issues: [] }
      : {
          value,
          issues: [
            issue(column, raw, 'The time is in another format.', 'created_at_format', value, true),
          ],
        };
  }
  if (zone === undefined) {
    const value = inUtc('Z');
    return {
      value,
      issues: [
        issue(
          column,
          raw,
          'The time has no time zone, so it is read as UTC.',
          'created_at_no_zone',
          value,
          true,
        ),
      ],
    };
  }
  if (/^[+-]/.test(zone)) {
    if (!/^[+-](0\d|1[0-4]):?[0-5]\d$/.test(zone)) {
      return unreadable;
    }
    const offset = zone.includes(':') ? zone : `${zone.slice(0, 3)}:${zone.slice(3)}`;
    const value = inUtc(offset);
    return {
      value,
      issues: [
        issue(
          column,
          raw,
          `The time is at offset ${offset}, converted to UTC.`,
          'created_at_offset',
          value,
          true,
        ),
      ],
    };
  }
  const offset = ZONE_OFFSETS[zone.toUpperCase()];
  if (offset === undefined) {
    return {
      value: raw,
      issues: [noFix(column, raw, `Unknown time zone "${zone}".`, 'created_at_zone_unknown')],
    };
  }
  const value = inUtc(offset);
  return {
    value,
    issues: [
      issue(
        column,
        raw,
        `The time is in ${zone} (${offset}), converted to UTC.`,
        'created_at_zone_name',
        value,
        true,
      ),
    ],
  };
}
