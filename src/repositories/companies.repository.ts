import type { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { CompanyView, FindCompaniesInput } from '../types/companies.types.js';
import { prisma } from './prisma.js';

const VIEW = { id: true, name: true, slug: true } as const;

// One page of companies, by name A to Z, and the total. `q` matches the name
// partially and in any case (ILIKE '%q%').
export async function findCompanies(
  { q, skip, take }: FindCompaniesInput,
  db: Db = prisma,
): Promise<{ items: CompanyView[]; total: number }> {
  const where: Prisma.CompanyWhereInput = q ? { name: { contains: q, mode: 'insensitive' } } : {};
  const [items, total] = await Promise.all([
    db.company.findMany({
      where,
      select: VIEW,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.company.count({ where }),
  ]);
  return { items, total };
}

export async function companyExists(id: number, db: Db = prisma): Promise<boolean> {
  return (await db.company.findUnique({ where: { id }, select: { id: true } })) !== null;
}
