import type { Db } from '../types/db.types.js';
import { prisma } from './prisma.js';

// The companies the expert works at now: roles with no end date, leaving out
// deleted ones (database.md, Experts).
export async function findCurrentCompanyIds(expertId: string, db: Db = prisma): Promise<number[]> {
  const roles = await db.employment.findMany({
    where: { expertId, endDate: null, deletedAt: null },
    select: { companyId: true },
  });
  return roles.map((role) => role.companyId);
}
