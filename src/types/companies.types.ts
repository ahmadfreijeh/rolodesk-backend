import type { Company } from '@prisma/client';
import type { z } from 'zod';
import type { addCompanyBody, listCompaniesQuery } from '../schemas/companies.schema.js';

export interface UpsertCompanyInput {
  name: string;
  slug: string;
}

// One company in prisma/seeders/data/companies.json.
export interface CompanySeed {
  name: string;
}

// A company as the API returns it.
export type CompanyView = Pick<Company, 'id' | 'name' | 'slug'>;

export type ListCompaniesQuery = z.infer<typeof listCompaniesQuery>;

export type AddCompanyInput = z.infer<typeof addCompanyBody>;

export interface FindCompaniesInput {
  q?: string;
  skip: number;
  take: number;
}
