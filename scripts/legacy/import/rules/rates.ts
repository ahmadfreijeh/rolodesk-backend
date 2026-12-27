import { CURRENCY_DECIMALS, decimalsOf } from '../../../../src/lib/currency.js';
import type { ImportIssue, RuleResult } from '../../../../src/types/legacy-import.types.js';
import { issue, noFix } from './issues.js';

// How people write an amount in a currency, with # for the amount. Matched
// without regard to case or spaces. Some marks stand for more than one
// currency ('kr'). A currency's code before or after the amount works too.
export const CURRENCY_MARKS: Record<string, string[]> = {
  USD: ['$#', 'US$#', '# dollars'],
  GBP: ['£#', '# pounds'],
  INR: ['₹#', 'Rs. #', 'Rs #', '# rupees'],
  EUR: ['€#', '#€', '# euros'],
  CHF: ['Fr. #', '# francs'],
  MXN: ['MX$#', '# pesos'],
  PLN: ['# zł', '# zloty'],
  CZK: ['# Kč', '# koruna'],
  SEK: ['# kr', '# kronor'],
  TRY: ['₺#', '# lira'],
  BRL: ['R$ #', '# reais'],
  CAD: ['C$#', '# Canadian dollars'],
  AUD: ['A$#', '# Australian dollars'],
  ZAR: ['R #', '# rand'],
  NOK: ['# kr', '# kroner'],
  DKK: ['# kr', '# kroner'],
  JPY: ['¥#', '# yen'],
  KWD: ['KD #', '# dinars'],
  AED: ['Dhs #', '# dirhams'],
  SGD: ['S$#', '# Singapore dollars'],
};

function markKey(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase();
}

const CURRENCIES_BY_MARK = new Map<string, string[]>();
for (const [currency, marks] of Object.entries(CURRENCY_MARKS)) {
  for (const mark of marks.map(markKey)) {
    CURRENCIES_BY_MARK.set(mark, [...(CURRENCIES_BY_MARK.get(mark) ?? []), currency]);
  }
}

// The currencies a mark such as '$#' or '#GBP' stands for.
function currenciesOf(mark: string): string[] {
  const key = markKey(mark);
  const code = key.replace('#', '').toUpperCase();
  if (CURRENCY_DECIMALS.has(code) && (key.startsWith('#') || key.endsWith('#'))) {
    return [code];
  }
  return CURRENCIES_BY_MARK.get(key) ?? [];
}

// The amount padded to the currency's decimals: 450 in USD → '450.00'. Never
// rounded here: too many decimals is its own issue.
function written(amount: number, currency: string): string {
  const decimals = CURRENCY_DECIMALS.get(currency);
  return decimals === undefined || decimalsOf(amount) > decimals
    ? String(amount)
    : amount.toFixed(decimals);
}

// An hourly rate in the row's currency. A blank one is left to the required
// checks.
export function checkRate(column: string, raw: string, currency: string): RuleResult {
  if (raw === '') {
    return { value: raw, issues: [] };
  }
  const issues: ImportIssue[] = [];
  let amount: number;

  const thousands = raw.match(/^(\d+(?:\.\d+)?)\s*k$/i);
  const number = raw.match(/\d[\d,]*(?:\.\d+)?/);
  if (/^\d+(\.\d+)?$/.test(raw)) {
    amount = Number(raw);
  } else if (thousands) {
    amount = Math.round(Number(thousands[1]) * 1000 * 10_000) / 10_000;
    issues.push(
      issue(
        column,
        raw,
        'The rate is written in thousands.',
        'rate_format',
        written(amount, currency),
        true,
      ),
    );
  } else if (number && /^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(number[0])) {
    amount = Number(number[0].replace(/,/g, ''));
    const mark = raw.replace(number[0], '#');
    const currencies = currenciesOf(mark);
    if (currencies.length === 0) {
      return {
        value: raw,
        issues: [noFix(column, raw, 'The rate can not be read.', 'rate_unreadable')],
      };
    }
    if (currencies.includes(currency)) {
      issues.push(
        issue(
          column,
          raw,
          'The rate is written with its currency.',
          'rate_format',
          written(amount, currency),
          true,
        ),
      );
    } else {
      issues.push(
        issue(
          column,
          raw,
          `The rate is in ${currencies.join(' or ')}, not the row's currency ${currency || '(blank)'}.`,
          'rate_other_currency',
          String(amount),
          false,
        ),
      );
      return { value: String(amount), issues };
    }
  } else {
    return {
      value: raw,
      issues: [noFix(column, raw, 'The rate can not be read.', 'rate_unreadable')],
    };
  }

  const allowed = CURRENCY_DECIMALS.get(currency);
  if (allowed !== undefined && decimalsOf(amount) > allowed) {
    const rounded = written(Number(amount.toFixed(allowed)), currency);
    issues.push(
      issue(
        column,
        raw,
        `The rate has more decimals than ${currency} allows (${allowed}).`,
        'rate_decimals',
        rounded,
        false,
      ),
    );
    return { value: rounded, issues };
  }
  return { value: issues.length > 0 ? written(amount, currency) : raw, issues };
}
