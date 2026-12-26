import { z } from 'zod';

// ?page (from 1, default 1) and ?pageSize (default 20, max 100), for every
// paged list (architecture.md, Lists).
export const pagingQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
