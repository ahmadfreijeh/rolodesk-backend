import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type { ImportUser, ImportUserId } from '../../../../src/types/legacy-import.types.js';

// Every user that isn't deleted, with their role.
export async function findUsers(db: Db = prisma): Promise<ImportUser[]> {
  const users = await db.user.findMany({
    where: { deletedAt: null },
    select: { email: true, name: true, role: { select: { name: true } } },
    orderBy: { email: 'asc' },
  });
  return users.map(({ email, name, role }) => ({ email, name, role: role.name }));
}

// Every user that isn't deleted, with their ID and role.
export async function findUserIds(db: Db = prisma): Promise<ImportUserId[]> {
  const users = await db.user.findMany({
    where: { deletedAt: null },
    select: { id: true, email: true, role: { select: { name: true } } },
    orderBy: { email: 'asc' },
  });
  return users.map(({ id, email, role }) => ({ id, email, role: role.name }));
}

export async function findRoleId(name: string, db: Db = prisma): Promise<number | null> {
  const role = await db.role.findUnique({ where: { name }, select: { id: true } });
  return role?.id ?? null;
}

export async function createUser(
  data: { email: string; name: string; roleId: number; passwordHash: string },
  db: Db = prisma,
): Promise<string> {
  const { id } = await db.user.create({ data, select: { id: true } });
  return id;
}
