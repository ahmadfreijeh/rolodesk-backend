import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type { CloseName, KnownCompanyName } from '../../../../src/types/legacy-import.types.js';

// Every company's name and every alias, with the company each belongs to.
export async function findKnownCompanyNames(db: Db = prisma): Promise<KnownCompanyName[]> {
  const [companies, aliases] = await Promise.all([
    db.company.findMany({ select: { id: true, name: true }, orderBy: { id: 'asc' } }),
    db.companyAlias.findMany({
      select: { name: true, company: { select: { id: true, name: true } } },
      orderBy: { id: 'asc' },
    }),
  ]);
  return [
    ...companies.map(({ id, name }) => ({ companyId: id, company: name, name, alias: false })),
    ...aliases.map(({ name, company }) => ({
      companyId: company.id,
      company: company.name,
      name,
      alias: true,
    })),
  ];
}

// Pairs of a name and another name whose pg_trgm similarity is at least
// threshold.
export async function findCloseNames(
  names: string[],
  others: string[],
  threshold: number,
  db: Db = prisma,
): Promise<CloseName[]> {
  if (names.length === 0 || others.length === 0) {
    return [];
  }
  return db.$queryRaw<CloseName[]>`
    SELECT a.name, b.other, similarity(a.name, b.other)::float8 AS similarity
    FROM unnest(${names}::text[]) AS a(name)
    JOIN unnest(${others}::text[]) AS b(other)
      ON a.name <> b.other AND similarity(a.name, b.other) >= ${threshold}
    ORDER BY a.name, similarity DESC, b.other`;
}

export async function isCompanySlugTaken(slug: string, db: Db = prisma): Promise<boolean> {
  const found = await db.company.findUnique({ where: { slug }, select: { id: true } });
  return found !== null;
}

export async function createCompany(name: string, slug: string, db: Db = prisma): Promise<number> {
  const { id } = await db.company.create({ data: { name, slug }, select: { id: true } });
  return id;
}

// Adds another name for a company. Returns false if the name is already taken
// (unique on lower(name)).
export async function createAlias(
  companyId: number,
  name: string,
  db: Db = prisma,
): Promise<boolean> {
  const { count } = await db.companyAlias.createMany({
    data: [{ companyId, name }],
    skipDuplicates: true,
  });
  return count > 0;
}
