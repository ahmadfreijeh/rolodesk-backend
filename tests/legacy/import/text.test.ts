import { describe, expect, it } from 'vitest';
import { issue, noFix } from '../../../scripts/legacy/import/rules/issues.js';
import { checkText, tidySpaces, ungarble } from '../../../scripts/legacy/import/rules/text.js';

// TASK-032: stray whitespace and garbled accents are certain fixes.
describe('issue and noFix', () => {
  it('builds an issue that is not applied yet', () => {
    expect(issue('name', ' a', 'Stray whitespace.', 'whitespace', 'a', true)).toEqual({
      column: 'name',
      raw: ' a',
      issue: 'Stray whitespace.',
      cleaned: 'a',
      applied_rule: 'whitespace',
      certain: true,
      applied: false,
    });
  });

  it('is never certain when there is no fix', () => {
    expect(issue('name', 'x', 'text', 'rule', null, true).certain).toBe(false);
    expect(noFix('phone', '', 'blank', 'required_blank')).toMatchObject({
      cleaned: null,
      certain: false,
      applied: false,
    });
  });
});

describe('tidySpaces', () => {
  it.each([
    [' Jane Doe', 'Jane Doe'],
    ['Jane Doe  ', 'Jane Doe'],
    ['\tJane Doe', 'Jane Doe'],
    ['Jane Doe\u00a0', 'Jane Doe'],
    ['Jane   Doe', 'Jane Doe'],
  ])('tidies %j to %j', (raw, tidy) => {
    expect(tidySpaces(raw)).toBe(tidy);
  });
});

describe('ungarble', () => {
  it('re-reads UTF-8 text that was read as Windows-1252', () => {
    expect(ungarble('JosÃ©')).toBe('José');
    expect(ungarble('MÃ¼ller')).toBe('Müller');
  });

  it('leaves plain ASCII and correct accents alone', () => {
    expect(ungarble('Jose')).toBeNull();
    expect(ungarble('José')).toBeNull();
    expect(ungarble('Zoë Ångström')).toBeNull();
  });
});

describe('checkText', () => {
  it('has no issue for a tidy value', () => {
    expect(checkText('name', 'José Pérez')).toEqual({ value: 'José Pérez', issues: [] });
  });

  it('fixes garbled accents as certain', () => {
    const { value, issues } = checkText('name', 'JosÃ© PÃ©rez');
    expect(value).toBe('José Pérez');
    expect(issues).toEqual([
      expect.objectContaining({
        column: 'name',
        raw: 'JosÃ© PÃ©rez',
        cleaned: 'José Pérez',
        applied_rule: 'garbled_text',
        certain: true,
        applied: false,
      }),
    ]);
  });

  it('fixes stray whitespace as certain', () => {
    const { value, issues } = checkText('name', '  Jane   Doe ');
    expect(value).toBe('Jane Doe');
    expect(issues).toEqual([
      expect.objectContaining({
        raw: '  Jane   Doe ',
        cleaned: 'Jane Doe',
        applied_rule: 'whitespace',
        certain: true,
      }),
    ]);
  });

  it('fixes garbled accents first, then whitespace, chaining raw and cleaned', () => {
    const { value, issues } = checkText('name', ' JosÃ©');
    expect(value).toBe('José');
    expect(issues.map((one) => [one.applied_rule, one.raw, one.cleaned])).toEqual([
      ['garbled_text', ' JosÃ©', ' José'],
      ['whitespace', ' José', 'José'],
    ]);
  });

  it("keeps the non-breaking space inside a garbled 'Š' as part of the letter", () => {
    const { value, issues } = checkText('name', 'Å\u00a0koda');
    expect(value).toBe('Škoda');
    expect(issues.map((one) => one.applied_rule)).toEqual(['garbled_text']);
  });
});
