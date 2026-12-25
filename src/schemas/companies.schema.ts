import { z } from 'zod';
import { slugify } from '../lib/slug.js';
import { pagingQuery } from './paging.schema.js';

export const listCompaniesQuery = pagingQuery.extend({
  // An empty search means no filter.
  q: z
    .string()
    .trim()
    .optional()
    .transform((q) => (q === '' ? undefined : q)),
});

function canSlugify(name: string): boolean {
  try {
    slugify(name);
    return true;
  } catch {
    return false;
  }
}

export const addCompanyBody = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .refine(canSlugify, 'Name must contain at least one letter (a to z) or digit'),
});
