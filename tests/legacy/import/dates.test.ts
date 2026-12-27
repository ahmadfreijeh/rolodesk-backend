import { describe, expect, it } from 'vitest';
import {
  checkCreatedAt,
  checkDate,
  dateOf,
  monthNumber,
} from '../../../scripts/legacy/import/rules/dates.js';

// TASK-032: dates read one way are certain, two ways a guess by country, and
// impossible or unreadable dates have no fix.
describe('dateOf', () => {
  it('builds a real day', () => {
    expect(dateOf(2020, 2, 29)).toBe('2020-02-29');
  });

  it.each([
    [2018, 2, 31],
    [2019, 2, 29],
    [2019, 13, 1],
    [2019, 0, 0],
  ])('returns null for %i-%i-%i', (year, month, day) => {
    expect(dateOf(year, month, day)).toBeNull();
  });
});

describe('monthNumber', () => {
  it.each([
    ['Mar', 3],
    ['March', 3],
    ['sep', 9],
    ['September', 9],
  ])('reads %j as %i', (name, month) => {
    expect(monthNumber(name)).toBe(month);
  });

  it.each([['Foo'], ['Marchy']])('returns null for %j', (name) => {
    expect(monthNumber(name)).toBeNull();
  });
});

describe('checkDate', () => {
  it('has no issue for a standard date', () => {
    expect(checkDate('terms_signed_date', '2019-03-04', 'United Kingdom')).toEqual({
      value: '2019-03-04',
      issues: [],
    });
  });

  it('leaves a blank date alone', () => {
    expect(checkDate('terms_signed_date', '', null)).toEqual({ value: '', issues: [] });
  });

  it.each([
    ['4 Mar 2019', 'United Kingdom', '2019-03-04'],
    ['4 March 2019', 'United States', '2019-03-04'],
    ['25/03/2019', 'United Kingdom', '2019-03-25'],
    ['25/03/2019', 'United States', '2019-03-25'],
    ['03/25/2019', 'United States', '2019-03-25'],
    ['04/04/2019', 'Germany', '2019-04-04'],
    ['2019/03/04', 'Germany', '2019-03-04'],
  ])('reads %j (%s) one way as %j, certain', (raw, country, value) => {
    const result = checkDate('terms_signed_date', raw, country);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'terms_signed_date',
        raw,
        cleaned: value,
        applied_rule: 'date_format',
        certain: true,
        applied: false,
      }),
    ]);
  });

  it.each([
    ['United States', '2019-03-04'],
    ['Canada', '2019-03-04'],
    ['United Kingdom', '2019-04-03'],
    ['Germany', '2019-04-03'],
    [null, '2019-04-03'],
  ])('guesses 03/04/2019 in %s as %j', (country, value) => {
    const result = checkDate('terms_signed_date', '03/04/2019', country);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw: '03/04/2019',
        cleaned: value,
        applied_rule: 'date_ambiguous',
        certain: false,
      }),
    ]);
  });

  it.each([['31/02/2018'], ['31/11/2019'], ['00/00/2019'], ['2019-02-30'], ['2019-13-04']])(
    'has no fix for the impossible date %j',
    (raw) => {
      const result = checkDate('terms_signed_date', raw, 'United Kingdom');
      expect(result.value).toBe(raw);
      expect(result.issues).toEqual([
        expect.objectContaining({ applied_rule: 'date_impossible', cleaned: null, certain: false }),
      ]);
    },
  );

  it('has no fix for a date that can not be read', () => {
    expect(checkDate('terms_signed_date', 'last spring', null).issues).toEqual([
      expect.objectContaining({ applied_rule: 'date_unreadable', cleaned: null, certain: false }),
    ]);
  });
});

describe('checkCreatedAt', () => {
  it('has no issue for a UTC time in the standard format', () => {
    expect(checkCreatedAt('created_at', '2019-03-04T10:00:00Z')).toEqual({
      value: '2019-03-04T10:00:00Z',
      issues: [],
    });
  });

  it.each([
    ['2019-03-04T10:00:00-05:00', '2019-03-04T15:00:00Z'],
    ['2019-03-04T10:00:00+0530', '2019-03-04T04:30:00Z'],
    ['2019-03-04 01:00:00 +02:00', '2019-03-03T23:00:00Z'],
  ])('converts the offset in %j to UTC, certain', (raw, value) => {
    const result = checkCreatedAt('created_at', raw);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw,
        cleaned: value,
        applied_rule: 'created_at_offset',
        certain: true,
      }),
    ]);
  });

  it.each([
    ['2019-03-04 10:00:00 EST', '2019-03-04T15:00:00Z'],
    ['2019-07-04 10:00:00 BST', '2019-07-04T09:00:00Z'],
    ['2019-03-04 10:00:00 SGT', '2019-03-04T02:00:00Z'],
  ])('converts the zone name in %j to UTC, certain', (raw, value) => {
    const result = checkCreatedAt('created_at', raw);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        cleaned: value,
        applied_rule: 'created_at_zone_name',
        certain: true,
      }),
    ]);
  });

  it('reads a time with no zone as UTC and still writes an issue', () => {
    const result = checkCreatedAt('created_at', '2019-03-04 10:00:00');
    expect(result.value).toBe('2019-03-04T10:00:00Z');
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw: '2019-03-04 10:00:00',
        cleaned: '2019-03-04T10:00:00Z',
        applied_rule: 'created_at_no_zone',
        certain: true,
      }),
    ]);
  });

  it('has no fix for an unknown zone name', () => {
    const result = checkCreatedAt('created_at', '2019-03-04 10:00:00 XYZ');
    expect(result.value).toBe('2019-03-04 10:00:00 XYZ');
    expect(result.issues).toEqual([
      expect.objectContaining({
        applied_rule: 'created_at_zone_unknown',
        cleaned: null,
        certain: false,
      }),
    ]);
  });

  it.each([['yesterday'], ['2019-02-30T10:00:00Z'], ['2019-03-04T25:00:00Z']])(
    'has no fix for the unreadable time %j',
    (raw) => {
      expect(checkCreatedAt('created_at', raw).issues).toEqual([
        expect.objectContaining({
          applied_rule: 'created_at_unreadable',
          cleaned: null,
          certain: false,
        }),
      ]);
    },
  );
});
