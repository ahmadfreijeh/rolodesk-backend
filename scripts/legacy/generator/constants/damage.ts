import type { LegacyFile, LegacyLineDamageKind } from '../../../../src/types/legacy.types.js';

// How often each kind hits a row it can apply to.
export const RATES = {
  dateFormat: 0.1,
  impossibleDate: 0.03,
  timeZone: 0.04,
  missingName: 0.02,
  missingEmail: 0.04,
  invalidEmail: 0.04,
  missingPhone: 0.05,
  invalidPhone: 0.04,
  rateStyle: 0.04,
  rateBlank: 0.03,
  employmentStyle: 0.1,
  garbled: 0.08,
  whitespace: 0.05,
  missingClient: 0.04,
  drift: 0.1,
  // Each of the three kinds of close owner email, so about 5% in all.
  ownerEmail: 0.017,
};

// Rows per file whose line is damaged: 11 with no ID, which are rejected, and 6
// with broken quoting. Only a few, because one broken quote can also break the
// rows after it.
export const LINES: Record<LegacyFile, Partial<Record<LegacyLineDamageKind, number>>> = {
  'experts.csv': {
    no_id: 8,
    unclosed_quote: 2,
    unescaped_quote: 2,
  },
  'clients.csv': { no_id: 1 },
  'projects.csv': {
    no_id: 2,
    unclosed_quote: 1,
    unescaped_quote: 1,
  },
};
// Small files get fewer: never more than this share of the rows for each kind.
export const MAX_LINE_SHARE = 0.05;

// The text column with commas in it, for damage to quoting.
export const TEXT_COLUMN = { 'experts.csv': 'bio', 'projects.csv': 'brief', 'clients.csv': '' };
