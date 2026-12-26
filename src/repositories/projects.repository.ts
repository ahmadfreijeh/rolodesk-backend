import type { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { FindProjectsInput, ProjectRecord } from '../types/projects.types.js';
import { prisma } from './prisma.js';

// The project's account, main contact, owner and restricted companies, leaving
// out deleted links (T007). Restricted companies are by name A to Z.
const PROJECT_INCLUDE = {
  account: { select: { id: true, name: true, type: true } },
  mainContact: { select: { id: true, name: true, email: true, phone: true } },
  owner: { select: { id: true, name: true } },
  restrictedCompanies: {
    where: { deletedAt: null },
    include: { company: { select: { id: true, name: true, slug: true } } },
    orderBy: [{ company: { name: 'asc' } }, { companyId: 'asc' }],
  },
} satisfies Prisma.ProjectInclude;

// One page of non-deleted projects, newest first, and the total.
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

// Locks the project row until the transaction ends (SELECT ... FOR UPDATE), so
// two bookings on the same project run one after the other and can't both pass
// the budget check, then reads it. Returns null if there is no such project.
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
