import { describe, expect, it } from 'vitest';
import { findDuplicates, similarNames } from '../../../scripts/legacy/import/rules/duplicates.js';
import type { ImportRecord, MatchRow } from '../../../src/types/legacy-import.types.js';

function expert(id: string, legacyId: string, values: ImportRecord, picked = true): MatchRow {
  return { id, legacyId, values, picked };
}

// TASK-033: likely duplicate experts are guesses on the later row, pointing at
// the earlier row's import_rows id.
describe('similarNames', () => {
  it.each([
    ['José García', 'jose garcia'],
    ['Jose  Garcia', 'JOSE GARCIA'],
    ['Jose Garcia', 'Garcia Jose'],
    ['Mary Anne Smith', 'Smith Mary Anne'],
    ['J. Garcia', 'Jose Garcia'],
    ['Jose Garcia', 'J Garcia'],
    ['Jose Garcia', 'Jose Garcai'],
    ['Jose Garcia', 'Jose Garca'],
  ])('finds %j and %j similar', (a, b) => {
    expect(similarNames(a, b)).toBe(true);
  });

  it.each([
    ['Jon Smith', 'Jonathan Smith'],
    ['Bob Jones', 'Robert Jones'],
    ['Jose Garcia', 'Maria Garcia'],
    ['K. Garcia', 'Jose Garcia'],
    ['', ''],
  ])('does not find %j and %j similar', (a, b) => {
    expect(similarNames(a, b)).toBe(false);
  });
});

describe('findDuplicates', () => {
  it('flags the same email in any case on the later row', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann@x.com', phone: '+44 20 7946 0001' }),
      expert('b', 'E-2', { name: 'Bob Ray', email: 'ANN@X.com', phone: '+44 20 7946 0002' }),
    ]);
    expect(found.has('a')).toBe(false);
    expect(found.get('b')).toEqual([
      expect.objectContaining({
        column: 'email',
        raw: 'ANN@X.com',
        applied_rule: 'duplicate_email',
        cleaned: 'a',
        certain: false,
        issue: expect.stringContaining('E-1'),
      }),
    ]);
  });

  it('flags the same phone compared as digits only', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann@x.com', phone: '+44 20 7946 0001' }),
      expert('b', 'E-2', { name: 'Bob Ray', email: 'bob@x.com', phone: '+442079460001' }),
    ]);
    expect(found.get('b')).toEqual([
      expect.objectContaining({ column: 'phone', applied_rule: 'duplicate_phone', cleaned: 'a' }),
    ]);
  });

  it('ignores a phone that is not valid', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann@x.com', phone: '+44 20' }),
      expert('b', 'E-2', { name: 'Bob Ray', email: 'bob@x.com', phone: '+44 20' }),
    ]);
    expect(found.size).toBe(0);
  });

  it.each([
    ['José García', 'jose garcia'],
    ['Jose Garcia', 'Garcia Jose'],
    ['Jose Garcia', 'J. Garcia'],
    ['J. Garcia', 'Jose Garcia'],
    ['Jose Garcia', 'Jose Garcai'],
  ])('flags %j then %j as duplicate_name', (first, second) => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: first, email: 'a@x.com', phone: '+44 20 7946 0001' }),
      expert('b', 'E-2', { name: second, email: 'b@x.com', phone: '+44 20 7946 0002' }),
    ]);
    expect(found.get('b')).toEqual([
      expect.objectContaining({ column: 'name', applied_rule: 'duplicate_name', cleaned: 'a' }),
    ]);
  });

  it('does not match a short form of a first name', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Jonathan Smith', email: 'a@x.com', phone: '+44 20 7946 0001' }),
      expert('b', 'E-2', { name: 'Jon Smith', email: 'b@x.com', phone: '+44 20 7946 0002' }),
    ]);
    expect(found.size).toBe(0);
  });

  it('gives two people with the same name but different email and phone only duplicate_name', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann.lee@x.com', phone: '+44 20 7946 0001' }),
      expert('b', 'E-2', { name: 'Ann Lee', email: 'alee@y.com', phone: '+1 212 555 0199' }),
    ]);
    expect(found.get('b')?.map(({ applied_rule }) => applied_rule)).toEqual(['duplicate_name']);
  });

  it('gives one issue per kind, all pointing at the same row', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann@x.com', phone: '+44 20 7946 0001' }),
      expert('b', 'E-2', { name: 'ann lee', email: 'Ann@x.com', phone: '+44 2079460001' }),
    ]);
    const issues = found.get('b') ?? [];
    expect(issues.map(({ applied_rule }) => applied_rule).toSorted()).toEqual([
      'duplicate_email',
      'duplicate_name',
      'duplicate_phone',
    ]);
    expect(issues.every(({ cleaned, certain }) => cleaned === 'a' && !certain)).toBe(true);
  });

  it('puts the issue on the later row by old CRM ID, whatever the order given', () => {
    const found = findDuplicates([
      expert('later', '10', { name: 'Ann Lee', email: 'ann@x.com', phone: '+44 20 7946 0001' }),
      expert('earlier', '9', { name: 'Bob Ray', email: 'ann@x.com', phone: '+44 20 7946 0002' }),
    ]);
    expect(found.has('earlier')).toBe(false);
    expect(found.get('later')).toEqual([
      expect.objectContaining({ cleaned: 'earlier', issue: expect.stringContaining('9') }),
    ]);
  });

  it('matches a picked row against an earlier row this run does not pick', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann@x.com', phone: '' }, false),
      expert('b', 'E-2', { name: 'Bob Ray', email: 'ann@x.com', phone: '' }),
    ]);
    expect(found.get('b')).toEqual([expect.objectContaining({ cleaned: 'a' })]);
  });

  it('gives no issue to a later row this run does not pick', () => {
    const found = findDuplicates([
      expert('a', 'E-1', { name: 'Ann Lee', email: 'ann@x.com', phone: '' }),
      expert('b', 'E-2', { name: 'Bob Ray', email: 'ann@x.com', phone: '' }, false),
    ]);
    expect(found.size).toBe(0);
  });

  it('does not match against rows it is not given', () => {
    const found = findDuplicates([
      expert('b', 'E-2', { name: 'Ann Lee', email: 'ann@x.com', phone: '+44 20 7946 0001' }),
    ]);
    expect(found.size).toBe(0);
  });
});
