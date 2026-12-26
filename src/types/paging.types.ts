import type { z } from 'zod';
import type { pagingQuery } from '../schemas/paging.schema.js';

export type PagingQuery = z.infer<typeof pagingQuery>;

// A paged list response (architecture.md, Lists).
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
