import { describe, expect, it } from 'vitest';
import {
  CLIENT_TYPES,
  COUNTRIES,
  PROJECT_STATUSES,
  SECTORS,
  checkPicklist,
  checkSectors,
  pick,
} from '../../../scripts/legacy/import/rules/picklists.js';

// TASK-032: picklist spellings on the synonym maps are certain; others have no fix.
describe('synonym maps', () => {
  it('has the 14 sectors', () => {
    expect(Object.keys(SECTORS)).toHaveLength(14);
  });

  it('has the client types and project statuses', () => {
    expect(Object.keys(CLIENT_TYPES).sort()).toEqual(['consulting', 'corporate', 'fund']);
    expect(Object.keys(PROJECT_STATUSES).sort()).toEqual(['Closed', 'Open']);
  });
});

describe('pick', () => {
  it.each([
    [COUNTRIES, 'U.K.', 'United Kingdom'],
    [COUNTRIES, 'usa', 'United States'],
    [COUNTRIES, 'United Kingdom', 'United Kingdom'],
    [SECTORS, 'Pharma', 'Pharmaceuticals'],
    [CLIENT_TYPES, 'PE', 'fund'],
    [PROJECT_STATUSES, 'active', 'Open'],
    [PROJECT_STATUSES, '0', 'Closed'],
  ])('reads %#: %j as %j', (map, spelling, value) => {
    expect(pick(map, spelling)).toBe(value);
  });

  it('returns null for a spelling not on the map', () => {
    expect(pick(COUNTRIES, 'Atlantis')).toBeNull();
  });
});

describe('checkPicklist', () => {
  it('has no issue for the value itself', () => {
    expect(checkPicklist('country', 'United Kingdom', COUNTRIES)).toEqual({
      value: 'United Kingdom',
      issues: [],
    });
  });

  it.each([
    ['country', 'U.K.', COUNTRIES, 'United Kingdom'],
    ['type', 'Consultancy', CLIENT_TYPES, 'consulting'],
    ['type', 'corp.', CLIENT_TYPES, 'corporate'],
    ['status', 'Done', PROJECT_STATUSES, 'Closed'],
    ['status', 'open', PROJECT_STATUSES, 'Open'],
  ])('fixes %s %j to %j as certain', (column, raw, map, value) => {
    const result = checkPicklist(column, raw, map);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        column,
        raw,
        cleaned: value,
        applied_rule: 'picklist_spelling',
        certain: true,
      }),
    ]);
  });

  it('has no fix for a spelling not on the map', () => {
    const result = checkPicklist('country', 'Atlantis', COUNTRIES);
    expect(result.value).toBe('Atlantis');
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw: 'Atlantis',
        cleaned: null,
        applied_rule: 'picklist_unknown',
        certain: false,
      }),
    ]);
  });

  it('leaves a blank value to the required checks', () => {
    expect(checkPicklist('country', '', COUNTRIES)).toEqual({ value: '', issues: [] });
  });
});

describe('checkSectors', () => {
  it('has no issue for known sectors', () => {
    expect(checkSectors('sectors', 'Technology; Banking')).toEqual({
      value: 'Technology; Banking',
      issues: [],
    });
  });

  it('fixes other spellings as certain', () => {
    const result = checkSectors('sectors', 'Tech; Pharma');
    expect(result.value).toBe('Technology; Pharmaceuticals');
    expect(result.issues).toEqual([
      expect.objectContaining({
        cleaned: 'Technology; Pharmaceuticals',
        applied_rule: 'picklist_spelling',
        certain: true,
      }),
    ]);
  });

  it('has no fix for a spelling not on the map', () => {
    const result = checkSectors('sectors', 'Tech; Widgets');
    expect(result.value).toBe('Tech; Widgets');
    expect(result.issues).toEqual([
      expect.objectContaining({ applied_rule: 'picklist_unknown', cleaned: null, certain: false }),
    ]);
  });

  it.each([[''], ['Widgets']])('has no fix when no sector can be read: %j', (raw) => {
    const result = checkSectors('sectors', raw);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ applied_rule: 'sectors_none', cleaned: null, certain: false }),
    );
  });
});
