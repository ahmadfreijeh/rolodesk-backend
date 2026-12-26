import type { Company } from '@prisma/client';
import type { z } from 'zod';
import type { listCompaniesQuery } from '../schemas/companies.schema.js';

// A company as the API returns it.
export type CompanyView = Pick<Company, 'id' | 'name' | 'slug'>;

export type ListCompaniesQuery = z.infer<typeof listCompaniesQuery>;

export interface FindCompaniesInput {
  q?: string;
  skip: number;
  take: number;
}
