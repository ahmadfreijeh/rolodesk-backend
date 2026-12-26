import { z } from 'zod';
import { CURRENCY_DECIMALS, fitsCurrency, isCurrency } from '../lib/currency.js';
import { todayUtc } from '../lib/dates.js';
import { pagingQuery } from './paging.schema.js';

const text = z.string().trim().min(1);

// Up to numeric(15,3): 12 digits before the point.
const hourlyRate = z.number().min(0).lt(1e12);

const currency = z
  .string()
  .refine(isCurrency, 'Must be an ISO 4217 currency code in capitals, such as EUR');

const sectorIds = z.array(z.number().int().positive()).min(1, 'Pick at least one sector');

function rateFitsCurrency(
  value: { hourlyRate?: number; currency?: string },
  ctx: z.RefinementCtx,
): void {
  const { hourlyRate: rate, currency: code } = value;
  if (rate === undefined || code === undefined || fitsCurrency(rate, code)) {
    return;
  }
  ctx.addIssue({
    code: 'custom',
    path: ['hourlyRate'],
    message: `${code} allows at most ${CURRENCY_DECIMALS.get(code)} decimals`,
  });
}

export const expertParams = z.object({ id: z.uuid() });

export const employmentParams = z.object({ id: z.uuid(), employmentId: z.uuid() });

// The compliance fields and expiring_soon can't be set here (TASK-015 and the
// daily job set them), so they aren't in the schema and are dropped if sent.
export const createExpertBody = z
  .object({
    name: text,
    email: z.email(),
    phone: text,
    country: text,
    bio: z.string().trim(),
    hourlyRate,
    currency,
    sectorIds,
  })
  .superRefine(rateFitsCurrency);

// Every field is optional. sectorIds, when sent, replaces the list. A new rate
// and currency are sent together, so the rate is always checked against its
// currency here.
export const updateExpertBody = z
  .object({
    name: text,
    email: z.email(),
    phone: text,
    country: text,
    bio: z.string().trim(),
    hourlyRate,
    currency,
    sectorIds,
  })
  .partial()
  .superRefine((value, ctx) => {
    if ((value.hourlyRate === undefined) !== (value.currency === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [value.hourlyRate === undefined ? 'hourlyRate' : 'currency'],
        message: 'Send hourlyRate and currency together',
      });
    }
    rateFitsCurrency(value, ctx);
  });

const endNotBeforeStart = (value: { startDate?: string; endDate?: string | null }) =>
  !value.startDate || !value.endDate || value.endDate >= value.startDate;
const END_BEFORE_START = { path: ['endDate'], message: 'endDate must be on or after startDate' };

export const createEmploymentBody = z
  .object({
    companyId: z.number().int().positive(),
    jobTitle: text,
    startDate: z.iso.date(),
    endDate: z.iso.date().nullable().optional(),
  })
  .refine(endNotBeforeStart, END_BEFORE_START);

// Every field is optional. endDate: null makes the role current again.
export const updateEmploymentBody = z
  .object({
    companyId: z.number().int().positive(),
    jobTitle: text,
    startDate: z.iso.date(),
    endDate: z.iso.date().nullable(),
  })
  .partial()
  .refine(endNotBeforeStart, END_BEFORE_START);

// An empty filter means no filter.
const filter = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

export const listExpertsQuery = pagingQuery.extend({
  name: filter,
  company: filter,
  sector: filter,
});

export const recordComplianceBody = z.object({
  // Today or earlier, in UTC (PRD 03).
  termsSignedAt: z.iso.date().refine((date) => date <= todayUtc(), "Can't be in the future"),
  conflictCheckPassed: z.boolean(),
});
