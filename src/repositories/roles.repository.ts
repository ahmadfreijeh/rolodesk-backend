import type { Role } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import { prisma } from './prisma.js';

export function upsertRoleByName(name: string, db: Db = prisma): Promise<Role> {
  return db.role.upsert({ where: { name }, create: { name }, update: {} });
}

export function findRoleByName(name: string, db: Db = prisma): Promise<Role | null> {
  return db.role.findUnique({ where: { name } });
}
