import { describe, expect, it } from 'vitest';
import {
  checkEmail,
  checkPhone,
  isEmail,
  isPhone,
} from '../../../scripts/legacy/import/rules/contacts.js';

// TASK-032: invalid emails and phones with an obvious fix are guesses; others have no fix.
describe('isEmail', () => {
  it('accepts what z.email() accepts', () => {
    expect(isEmail('jane.doe@acme.com')).toBe(true);
  });

  it.each([['jane.doeacme.com'], ['jane@@acme.com'], ['jane@acme'], ['jane@']])(
    'refuses %j',
    (email) => {
      expect(isEmail(email)).toBe(false);
    },
  );
});

describe('isPhone', () => {
  it.each([['+44 7700 900123'], ['+1-212-555-0100'], ['+12345678'], ['+123456789012345']])(
    'accepts %j',
    (phone) => {
      expect(isPhone(phone)).toBe(true);
    },
  );

  it.each([
    ['447700900123', 'no +'],
    ['+44 77', 'fewer than 8 digits'],
    ['+1234567', '7 digits'],
    ['+1234567890123456', '16 digits'],
    ['+44 7700 90012O', 'a letter'],
    ['+44 (20) 7946 0000', 'brackets'],
  ])('refuses %j (%s)', (phone) => {
    expect(isPhone(phone)).toBe(false);
  });
});

describe('checkEmail', () => {
  it('has no issue for a valid email', () => {
    expect(checkEmail('email', 'jane@acme.com')).toEqual({ value: 'jane@acme.com', issues: [] });
  });

  it('leaves a blank email to the required checks', () => {
    expect(checkEmail('email', '')).toEqual({ value: '', issues: [] });
  });

  it.each([
    ['jane@@acme.com', 'jane@acme.com'],
    ['jane at acme.com', 'jane@acme.com'],
  ])('guesses %j as %j', (raw, fixed) => {
    const result = checkEmail('contact_1_email', raw);
    expect(result.value).toBe(fixed);
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'contact_1_email',
        raw,
        cleaned: fixed,
        applied_rule: 'email_invalid',
        certain: false,
      }),
    ]);
  });

  it.each([['janeacme.com'], ['jane@acme'], ['jane@']])('has no fix for %j', (raw) => {
    const result = checkEmail('email', raw);
    expect(result.value).toBe(raw);
    expect(result.issues).toEqual([
      expect.objectContaining({ applied_rule: 'email_invalid', cleaned: null, certain: false }),
    ]);
  });
});

describe('checkPhone', () => {
  it('has no issue for a valid phone', () => {
    expect(checkPhone('phone', '+44 7700 900123')).toEqual({
      value: '+44 7700 900123',
      issues: [],
    });
  });

  it('leaves a blank phone to the required checks', () => {
    expect(checkPhone('phone', '')).toEqual({ value: '', issues: [] });
  });

  it.each([
    ['+44 7700 90012O', '+44 7700 900120', 'a letter O for a 0'],
    ['+44 7700 900123' + '44 7700 900123', '+44 7700 900123', 'pasted twice'],
    ['+44 7700 900123+44 7700 900123', '+44 7700 900123', 'pasted twice with the +'],
  ])('guesses %j as %j (%s)', (raw, fixed) => {
    const result = checkPhone('phone', raw);
    expect(result.value).toBe(fixed);
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw,
        cleaned: fixed,
        applied_rule: 'phone_invalid',
        certain: false,
      }),
    ]);
  });

  it.each([['+44 77'], ['call the office']])('has no fix for %j', (raw) => {
    const result = checkPhone('phone', raw);
    expect(result.value).toBe(raw);
    expect(result.issues).toEqual([
      expect.objectContaining({ applied_rule: 'phone_invalid', cleaned: null, certain: false }),
    ]);
  });
});
