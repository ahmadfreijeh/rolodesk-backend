import type { Db } from '../types/db.types.js';
import type { EmploymentData, EmploymentRecord } from '../types/experts.types.js';
import { prisma } from './prisma.js';

const INCLUDE = { company: { select: { id: true, name: true, slug: true } } } as const;

// The role, only if it isn't deleted and belongs to this expert.
export function findActiveEmployment(
  id: string,
  expertId: string,
  db: Db = prisma,
): Promise<EmploymentRecord | null> {
  return db.employment.findFirst({ where: { id, expertId, deletedAt: null }, include: INCLUDE });
}

export function createEmployment(
  expertId: string,
  data: Required<Omit<EmploymentData, 'endDate'>> & Pick<EmploymentData, 'endDate'>,
  db: Db = prisma,
): Promise<EmploymentRecord> {
  return db.employment.create({ data: { ...data, expertId }, include: INCLUDE });
}

export function updateEmployment(
  id: string,
  data: EmploymentData,
  db: Db = prisma,
): Promise<EmploymentRecord> {
  return db.employment.update({ where: { id }, data, include: INCLUDE });
}

export async function softDeleteEmployment(id: string, db: Db = prisma): Promise<void> {
  await db.employment.update({ where: { id }, data: { deletedAt: new Date() } });
}

// Seeders only (TASK-020): writes the role with a fixed ID, so a re-run updates
// it instead of adding another.
export async function upsertEmploymentById(
  id: string,
  expertId: string,
  data: Required<EmploymentData>,
  db: Db = prisma,
): Promise<void> {
  const row = { ...data, expertId };
  await db.employment.upsert({ where: { id }, create: { id, ...row }, update: row });
}
