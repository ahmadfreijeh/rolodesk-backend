import type { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { FindProjectsInput, ProjectRecord } from '../types/projects.types.js';
import { prisma } from './prisma.js';

const PROJECT_INCLUDE = {
  account: { select: { id: true, name: true, type: true } },
  mainContact: { select: { id: true, name: true, email: true, phone: true, timeZone: true } },
  owner: { select: { id: true, name: true } },
  restrictedCompanies: {
    where: { deletedAt: null },
    include: { company: { select: { id: true, name: true, slug: true } } },
    orderBy: [{ company: { name: 'asc' } }, { companyId: 'asc' }],
  },
} satisfies Prisma.ProjectInclude;

export async function findProjects(
  { status, skip, take }: FindProjectsInput,
  db: Db = prisma,
): Promise<{ items: ProjectRecord[]; total: number }> {
  const where: Prisma.ProjectWhereInput = { deletedAt: null, ...(status && { status }) };
  const [items, total] = await Promise.all([
    db.project.findMany({
      where,
      include: PROJECT_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.project.count({ where }),
  ]);
  return { items, total };
}

export function findActiveProject(id: string, db: Db = prisma): Promise<ProjectRecord | null> {
  return db.project.findFirst({ where: { id, deletedAt: null }, include: PROJECT_INCLUDE });
}

// Locks the row (FOR UPDATE), so two bookings can't both pass the budget check.
export async function lockActiveProject(id: string, db: Db): Promise<ProjectRecord | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM projects
    WHERE id = ${id}::uuid AND deleted_at IS NULL
    FOR UPDATE`;
  if (rows.length === 0) {
    return null;
  }
  return findActiveProject(id, db);
}
