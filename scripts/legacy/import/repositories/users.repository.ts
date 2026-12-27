import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type { ImportUser } from '../../../../src/types/legacy-import.types.js';

// Every user that isn't deleted, with their role.
export async function findUsers(db: Db = prisma): Promise<ImportUser[]> {
  const users = await db.user.findMany({
    where: { deletedAt: null },
    select: { email: true, name: true, role: { select: { name: true } } },
    orderBy: { email: 'asc' },
  });
  return users.map(({ email, name, role }) => ({ email, name, role: role.name }));
}
