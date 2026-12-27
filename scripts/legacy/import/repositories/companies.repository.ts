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
