import type { RuleResult } from '../../../../src/types/legacy-import.types.js';
import { issue } from './issues.js';

// Windows-1252 for the bytes 0x80 to 0x9F, where it differs from Latin-1.
const WINDOWS_1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const UTF8 = new TextDecoder('utf-8', { fatal: true });

// Tabs, non-breaking spaces and runs of spaces become one space, and the ends
// are trimmed.
export function tidySpaces(text: string): string {
  return text.replace(/[\s\u00a0]+/g, ' ').trim();
}

// "JosÃ©" → "José": UTF-8 text that was read as Windows-1252. Returns null if
// the text doesn't re-read as valid UTF-8, so it isn't garbled.
export function ungarble(text: string): string | null {
  if (/^\p{ASCII}*$/u.test(text)) {
    return null;
  }
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) as number;
    const at = WINDOWS_1252.indexOf(char);
    if (at !== -1) {
      bytes.push(0x80 + at);
    } else if (code <= 0xff) {
      bytes.push(code);
    } else {
      return null;
    }
  }
  try {
    const fixed = UTF8.decode(Uint8Array.from(bytes));
    return fixed === text ? null : fixed;
  } catch {
    return null;
  }
}

// Garbled accents, then stray whitespace, both certain. In this order because
// a garbled 'Š' holds a non-breaking space.
export function checkText(column: string, raw: string): RuleResult {
  const issues = [];
  let value = raw;
  const fixed = ungarble(value);
  if (fixed !== null) {
    issues.push(
      issue(
        column,
        value,
        'Garbled accents: UTF-8 read as Windows-1252.',
        'garbled_text',
        fixed,
        true,
      ),
    );
    value = fixed;
  }
  const spaced = tidySpaces(value);
  if (spaced !== value) {
    issues.push(issue(column, value, 'Stray whitespace.', 'whitespace', spaced, true));
    value = spaced;
  }
  return { value, issues };
}
