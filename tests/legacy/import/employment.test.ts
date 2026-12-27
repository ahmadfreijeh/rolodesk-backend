import { describe, expect, it } from 'vitest';
import { checkEmployment, roleDate } from '../../../scripts/legacy/import/rules/employment.js';

// TASK-032: employment in another readable style gets the standard text as its
// fix, certain only when every date is a full date.
describe('roleDate', () => {
  it.each([
    ['2019-03-04', '2019-03-04', false],
    ['4 Mar 2019', '2019-03-04', false],
    ['Mar 2019', '2019-03-01', true],
    ['03/2019', '2019-03-01', true],
    ['2019', '2019-01-01', true],
  ])('reads %j as %j (partial %s)', (text, date, partial) => {
    expect(roleDate(text, false)).toEqual({ date, partial });
  });

  it.each([['present'], ['current'], ['now'], ['']])(
    'reads %j as a role that has not ended',
    (text) => {
      expect(roleDate(text, true)).toEqual({ date: null, partial: false });
    },
  );

  it('refuses "present" for a start date', () => {
    expect(roleDate('present', false)).toBeNull();
  });

  it.each([['2019-02-30'], ['13/2019'], ['sometime']])('can not read %j', (text) => {
    expect(roleDate(text, true)).toBeNull();
  });
});

describe('checkEmployment', () => {
  const STANDARD =
    '2019-03-04 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-03: Analyst at Audi';

  it('has no issue for the standard text', () => {
    expect(checkEmployment('employment_history', STANDARD)).toEqual({
      value: STANDARD,
      issues: [],
    });
  });

  it('leaves a blank value alone', () => {
    expect(checkEmployment('employment_history', '')).toEqual({ value: '', issues: [] });
  });

  it('fixes another style with full dates to the standard text, certain', () => {
    const raw =
      'Head of Sales, BMW (4 Mar 2019 - current) / Analyst, Audi (1 Jan 2015 - 3 Mar 2019)';
    const result = checkEmployment('employment_history', raw);
    expect(result.value).toBe(STANDARD);
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'employment_history',
        raw,
        cleaned: STANDARD,
        applied_rule: 'employment_format',
        certain: true,
      }),
    ]);
  });

  it.each([
    [
      'Head of Sales, BMW (Mar 2019 - current) / Analyst, Audi (Jan 2015 - Mar 2019)',
      '2019-03-01 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-01: Analyst at Audi',
    ],
    [
      'Audi: Analyst 01/2015-03/2019 | BMW: Head of Sales 03/2019-',
      '2019-03-01 to present: Head of Sales at BMW; 2015-01-01 to 2019-03-01: Analyst at Audi',
    ],
    [
      'Head of Sales @ BMW 2019-now, Analyst @ Audi 2015-2019',
      '2019-01-01 to present: Head of Sales at BMW; 2015-01-01 to 2019-01-01: Analyst at Audi',
    ],
  ])('guesses %j as the standard text when a date gives only a month or year', (raw, value) => {
    const result = checkEmployment('employment_history', raw);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw,
        cleaned: value,
        applied_rule: 'employment_format',
        certain: false,
      }),
    ]);
  });

  it('guesses the standard style when one of its dates gives only a year', () => {
    const result = checkEmployment('employment_history', '2019 to present: Head of Sales at BMW');
    expect(result.value).toBe('2019-01-01 to present: Head of Sales at BMW');
    expect(result.issues).toEqual([
      expect.objectContaining({ applied_rule: 'employment_format', certain: false }),
    ]);
  });

  it.each([
    [
      'Analyst @ Banco Santander, S.A. 2015-2019, Head of Sales @ BMW 2019-now',
      '2019-01-01 to present: Head of Sales at BMW; 2015-01-01 to 2019-01-01: Analyst at Banco Santander, S.A.',
    ],
    [
      'Analyst, Banco Santander, S.A. (Jan 2015 - Mar 2019)',
      '2015-01-01 to 2019-03-01: Analyst at Banco Santander, S.A.',
    ],
  ])('reads a company name that holds the separator: %j', (raw, value) => {
    expect(checkEmployment('employment_history', raw).value).toBe(value);
  });

  it('has no fix for a role that ends before it starts', () => {
    const raw = 'Head of Sales, BMW (Mar 2019 - Jan 2018)';
    const result = checkEmployment('employment_history', raw);
    expect(result.value).toBe(raw);
    expect(result.issues).toEqual([
      expect.objectContaining({ applied_rule: 'employment_dates', cleaned: null, certain: false }),
    ]);
  });

  it.each([
    ['Worked at BMW for a while'],
    ['Head of Sales, BMW (sometime - current)'],
    ['2019-03-04 to present: Head of Sales at BMW; not sure what else'],
  ])('has no fix for text that can not be read into roles: %j', (raw) => {
    const result = checkEmployment('employment_history', raw);
    expect(result.value).toBe(raw);
    expect(result.issues).toEqual([
      expect.objectContaining({
        applied_rule: 'employment_unreadable',
        cleaned: null,
        certain: false,
      }),
    ]);
  });
});
