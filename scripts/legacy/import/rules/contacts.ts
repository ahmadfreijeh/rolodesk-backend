import { z } from 'zod';
import type { RuleResult } from '../../../../src/types/legacy-import.types.js';
import { issue, noFix } from './issues.js';

const EMAIL = z.email();

export function isEmail(text: string): boolean {
  return EMAIL.safeParse(text).success;
}

// A + then digits, spaces and hyphens, with 8 to 15 digits (E.164).
export function isPhone(text: string): boolean {
  const digits = text.replace(/\D/g, '').length;
  return /^\+\d[\d -]*\d$/.test(text) && digits >= 8 && digits <= 15;
}

// An email. '@@' and ' at ' have an obvious fix, which is still a guess. A
// blank one is left to the required checks.
export function checkEmail(column: string, raw: string): RuleResult {
  if (raw === '' || isEmail(raw)) {
    return { value: raw, issues: [] };
  }
  const fixed = raw.replace(/@{2,}/, '@').replace(/\s+at\s+/i, '@');
  if (fixed !== raw && isEmail(fixed)) {
    return {
      value: fixed,
      issues: [issue(column, raw, 'The email is not valid.', 'email_invalid', fixed, false)],
    };
  }
  return { value: raw, issues: [noFix(column, raw, 'The email is not valid.', 'email_invalid')] };
}

// The number pasted twice, such as '+44 7700 900123' then '44 7700 900123'.
function firstCopy(text: string): string | null {
  for (let at = 1; at < text.length; at++) {
    const [first, rest] = [text.slice(0, at), text.slice(at)];
    if (rest === first || rest === first.replace(/^\+/, '')) {
      return first;
    }
  }
  return null;
}

// A phone. A letter O for a 0 and a number pasted twice have an obvious fix,
// which is still a guess. A blank one is left to the required checks.
export function checkPhone(column: string, raw: string): RuleResult {
  if (raw === '' || isPhone(raw)) {
    return { value: raw, issues: [] };
  }
  for (const fixed of [raw.replace(/[oO]/g, '0'), firstCopy(raw)]) {
    if (fixed !== null && fixed !== raw && isPhone(fixed)) {
      return {
        value: fixed,
        issues: [issue(column, raw, 'The phone is not valid.', 'phone_invalid', fixed, false)],
      };
    }
  }
  return { value: raw, issues: [noFix(column, raw, 'The phone is not valid.', 'phone_invalid')] };
}
