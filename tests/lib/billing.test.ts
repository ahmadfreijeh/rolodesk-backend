import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { billableMinutes, creditsFor, feeFor } from '../../src/lib/billing.js';

// TASK-023: round up to the next 15 minutes, with a minimum of 30.
describe('billableMinutes', () => {
  it.each([
    [1, 30],
    [10, 30],
    [30, 30],
    [31, 45],
    [37, 45],
    [45, 45],
    [46, 60],
    [61, 75],
    [480, 480],
  ])('bills %i minutes as %i', (minutes, billable) => {
    expect(billableMinutes(minutes)).toBe(billable);
  });
});

// TASK-023: 1 credit per billable hour.
describe('creditsFor', () => {
  it('gives 0.75 credits for 45 billable minutes', () => {
    expect(creditsFor(45)).toBe(0.75);
  });

  it('gives 0.5 credits for 30 billable minutes', () => {
    expect(creditsFor(30)).toBe(0.5);
  });
});

// TASK-024: rate x billable hours, rounded half up to the currency's decimals.
describe('feeFor', () => {
  it('gives 225.00 EUR for 45 minutes at 300 EUR per hour', () => {
    const fee = feeFor(new Prisma.Decimal(300), 45, 'EUR');
    expect(fee.toFixed(2)).toBe('225.00');
    expect(fee.toNumber()).toBe(225);
  });

  it('rounds half up: 333.33 EUR for 45 minutes (249.9975) gives 250.00', () => {
    expect(feeFor(new Prisma.Decimal('333.33'), 45, 'EUR').toFixed(2)).toBe('250.00');
  });

  it('gives JPY fees with no decimals: 20001 JPY for 45 minutes gives 15001', () => {
    const fee = feeFor(new Prisma.Decimal(20001), 45, 'JPY');
    expect(fee.toString()).toBe('15001');
    expect(fee.decimalPlaces()).toBe(0);
  });

  it('gives KWD fees with 3 decimals: 16.46 KWD for 45 minutes gives 12.345', () => {
    const fee = feeFor(new Prisma.Decimal('16.46'), 45, 'KWD');
    expect(fee.toString()).toBe('12.345');
  });

  it('uses exact decimal math with no float error', () => {
    // 0.1 x 3 in floats is 0.30000000000000004.
    expect(feeFor(new Prisma.Decimal('0.1'), 180, 'EUR').toString()).toBe('0.3');
  });
});
