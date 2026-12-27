import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type { NewProject } from '../../../../src/types/legacy-import.types.js';

// Creates a project with its restricted companies. Returns its ID.
export async function createProject(
  { restrictedCompanyIds, ...project }: NewProject,
  db: Db = prisma,
): Promise<string> {
  const { id } = await db.project.create({
    data: {
      ...project,
      restrictedCompanies: {
        create: restrictedCompanyIds.map((companyId) => ({
          companyId,
          createdAt: project.createdAt,
        })),
      },
    },
    select: { id: true },
  });
  return id;
}
