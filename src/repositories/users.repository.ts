import type { User } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { UpsertUserInput, UserWithRole } from '../types/users.types.js';
import { prisma } from './prisma.js';

// Emails are unique only among active users, ignoring case (a partial index
// Prisma can't see), so Prisma's upsert can't key on email: find, then write.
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

// Active (non-deleted) user by email, ignoring case, with their role (T007).
export function findActiveUserByEmail(
  email: string,
  db: Db = prisma,
): Promise<UserWithRole | null> {
  return db.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
    include: { role: true },
  });
}

// User by ID with their role, deleted users included, so the auth step can
// reject them (T009).
export function findUserByIdWithRole(id: string, db: Db = prisma): Promise<UserWithRole | null> {
  return db.user.findUnique({ where: { id }, include: { role: true } });
}
