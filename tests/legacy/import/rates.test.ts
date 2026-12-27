import { describe, expect, it } from 'vitest';
import { checkRate } from '../../../scripts/legacy/import/rules/rates.js';

// TASK-032: rates with a mark in the row's currency are certain; another
// currency or too many decimals is a guess; an unreadable rate has no fix.
describe('checkRate', () => {
  it.each([
    ['450', 'USD'],
    ['450.50', 'USD'],
    ['60000', 'JPY'],
    ['45.500', 'KWD'],
  ])('has no issue for the plain rate %j in %s', (raw, currency) => {
    expect(checkRate('hourly_rate', raw, currency)).toEqual({ value: raw, issues: [] });
  });

  it('leaves a blank rate to the required checks', () => {
    expect(checkRate('hourly_rate', '', 'USD')).toEqual({ value: '', issues: [] });
  });

  it.each([
    ['$450', 'USD', '450.00'],
    ['450 GBP', 'GBP', '450.00'],
    ['GBP 450', 'GBP', '450.00'],
    ['£450', 'GBP', '450.00'],
    ['60,000 yen', 'JPY', '60000'],
    ['¥60,000', 'JPY', '60000'],
    ['KD 45.500', 'KWD', '45.500'],
    ['Rs. 2,500', 'INR', '2500.00'],
    ['450 kr', 'SEK', '450.00'],
    ['450 kr', 'NOK', '450.00'],
    ['4.5k', 'USD', '4500.00'],
    ['4.5K', 'GBP', '4500.00'],
  ])('reads %j in %s as %j, certain', (raw, currency, value) => {
    const result = checkRate('hourly_rate', raw, currency);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        column: 'hourly_rate',
        raw,
        cleaned: value,
        applied_rule: 'rate_format',
        certain: true,
        applied: false,
      }),
    ]);
  });

  it.each([
    ['£450', 'USD', '450'],
    ['450 EUR', 'GBP', '450'],
    ['60,000 yen', 'USD', '60000'],
    ['450 kr', 'EUR', '450'],
  ])('guesses %j in a %s row: the amount, not certain', (raw, currency, value) => {
    const result = checkRate('hourly_rate', raw, currency);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw,
        cleaned: value,
        applied_rule: 'rate_other_currency',
        certain: false,
      }),
    ]);
  });

  it.each([
    ['450.129', 'USD', '450.13'],
    ['60000.5', 'JPY', '60001'],
    ['45.5006', 'KWD', '45.501'],
  ])('guesses %j in %s rounded to %j', (raw, currency, value) => {
    const result = checkRate('hourly_rate', raw, currency);
    expect(result.value).toBe(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        raw,
        cleaned: value,
        applied_rule: 'rate_decimals',
        certain: false,
      }),
    ]);
  });

  it('flags too many decimals on a rate written with its currency', () => {
    const result = checkRate('hourly_rate', '$450.129', 'USD');
    expect(result.value).toBe('450.13');
    expect(result.issues).toContainEqual(
      expect.objectContaining({ applied_rule: 'rate_decimals', cleaned: '450.13', certain: false }),
    );
  });

  it.each([['about four hundred'], ['450 XYZ'], ['450-500'], ['1,00,000']])(
    'has no fix for the unreadable rate %j',
    (raw) => {
      const result = checkRate('hourly_rate', raw, 'USD');
      expect(result.value).toBe(raw);
      expect(result.issues).toEqual([
        expect.objectContaining({ applied_rule: 'rate_unreadable', cleaned: null, certain: false }),
      ]);
    },
  );
});
