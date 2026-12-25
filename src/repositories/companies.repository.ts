import type { Company } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { UpsertCompanyInput } from '../types/companies.types.js';
import { prisma } from './prisma.js';

export function upsertCompanyBySlug(input: UpsertCompanyInput, db: Db = prisma): Promise<Company> {
  return db.company.upsert({
    where: { slug: input.slug },
    create: { name: input.name, slug: input.slug },
    update: { name: input.name },
  });
}
