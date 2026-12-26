import { Prisma } from '@prisma/client';
import { CURRENCY_DECIMALS } from './currency.js';

// Billable time (PRD 04): the same rule is used for the expert fee and for
// client credits. Round the length up to the next 15 minutes, with a minimum
// of 30 minutes.
const STEP_MINUTES = 15;
const MIN_MINUTES = 30;

export function billableMinutes(minutes: number): number {
  return Math.max(MIN_MINUTES, Math.ceil(minutes / STEP_MINUTES) * STEP_MINUTES);
}

// The client pays 1 credit per billable hour: 45 minutes cost 0.75 credits.
// Billable minutes are always a multiple of 15, so credits are whole quarters
// and need no rounding.
export function creditsFor(billable: number): number {
  return billable / 60;
}

// The expert fee (PRD 04): the hourly rate × billable hours, rounded half up to
// the currency's decimals (none for JPY, 2 for EUR, 3 for KWD). Decimal math,
// so no float error: 300 EUR and 45 minutes give 225.00.
export function feeFor(
  hourlyRate: Prisma.Decimal,
  billable: number,
  currency: string,
): Prisma.Decimal {
  const decimals = CURRENCY_DECIMALS.get(currency);
  if (decimals === undefined) {
    throw new Error(`Unknown currency ${currency}`);
  }
  return hourlyRate.mul(billable).div(60).toDecimalPlaces(decimals, Prisma.Decimal.ROUND_HALF_UP);
}
