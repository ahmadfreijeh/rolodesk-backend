import type { User } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { UpsertUserInput, UserWithRole } from '../types/users.types.js';
import { prisma } from './prisma.js';

// Prisma's upsert can't key on email: its unique index is partial (active users only).
export async function upsertUserByEmail(input: UpsertUserInput, db: Db = prisma): Promise<User> {
  const existing = await db.user.findFirst({
    where: { email: { equals: input.email, mode: 'insensitive' }, deletedAt: null },
  });
  const data = { name: input.name, roleId: input.roleId, passwordHash: input.passwordHash };
  if (existing) {
    return db.user.update({ where: { id: existing.id }, data });
  }
  return db.user.create({ data: { ...data, email: input.email } });
}

export function findActiveUserByEmail(
  email: string,
  db: Db = prisma,
): Promise<UserWithRole | null> {
  return db.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
    include: { role: true },
  });
}

// Includes deleted users: the auth step rejects them.
export function findUserByIdWithRole(id: string, db: Db = prisma): Promise<UserWithRole | null> {
  return db.user.findUnique({ where: { id }, include: { role: true } });
}
