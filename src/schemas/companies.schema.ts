import { z } from 'zod';
import { pagingQuery } from './paging.schema.js';

export const listCompaniesQuery = pagingQuery.extend({
  // An empty search means no filter.
  q: z
    .string()
    .trim()
    .optional()
    .transform((q) => (q === '' ? undefined : q)),
});
