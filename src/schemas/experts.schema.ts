import { z } from 'zod';
import { todayUtc } from '../lib/dates.js';
import { pagingQuery } from './paging.schema.js';

export const expertParams = z.object({ id: z.uuid() });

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
