import { Prisma } from '@prisma/client';
import type { Company } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type {
  CompanyView,
  FindCompaniesInput,
  UpsertCompanyInput,
} from '../types/companies.types.js';
import { prisma } from './prisma.js';

const VIEW = { id: true, name: true, slug: true } as const;

export function upsertCompanyBySlug(input: UpsertCompanyInput, db: Db = prisma): Promise<Company> {
  return db.company.upsert({
    where: { slug: input.slug },
    create: { name: input.name, slug: input.slug },
    update: { name: input.name },
  });
}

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

export async function isCompanySlugTaken(slug: string, db: Db = prisma): Promise<boolean> {
  return (await db.company.findUnique({ where: { slug }, select: { id: true } })) !== null;
}

// Creates the company, or returns null if another write took the slug first.
export async function createCompany(
  input: UpsertCompanyInput,
  db: Db = prisma,
): Promise<CompanyView | null> {
  try {
    return await db.company.create({ data: input, select: VIEW });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return null;
    }
    throw err;
  }
}

export async function companyExists(id: number, db: Db = prisma): Promise<boolean> {
  return (await db.company.findUnique({ where: { id }, select: { id: true } })) !== null;
}

// The company's ID by slug, or null if there is none.
export async function findCompanyIdBySlug(slug: string, db: Db = prisma): Promise<number | null> {
  const company = await db.company.findUnique({ where: { slug }, select: { id: true } });
  return company?.id ?? null;
}
