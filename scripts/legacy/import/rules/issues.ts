import type { ImportIssue } from '../../../../src/types/legacy-import.types.js';

// One issue on a column. cleaned is null when there is no fix to suggest.
export function issue(
  column: string | null,
  raw: string | null,
  text: string,
  rule: string,
  cleaned: string | null,
  certain: boolean,
): ImportIssue {
  return {
    column,
    raw,
    issue: text,
    cleaned,
    applied_rule: rule,
    certain: cleaned !== null && certain,
    applied: false,
  };
}

// An issue with nothing to suggest.
export function noFix(
  column: string | null,
  raw: string | null,
  text: string,
  rule: string,
): ImportIssue {
  return issue(column, raw, text, rule, null, false);
}
