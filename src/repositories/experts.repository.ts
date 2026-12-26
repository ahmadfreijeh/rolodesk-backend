import type { Expert, Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { ComplianceData, ExpertProfileData, ExpertRecord } from '../types/experts.types.js';
import { prisma } from './prisma.js';

const VIEW = { id: true, name: true, slug: true } as const;

// The expert's sectors and roles, leaving out deleted ones (T007). Roles are
// newest first.
export const EXPERT_INCLUDE = {
  sectors: {
    where: { deletedAt: null },
    include: { sector: { select: VIEW } },
    orderBy: { createdAt: 'asc' },
  },
  employments: {
    where: { deletedAt: null },
    include: { company: { select: VIEW } },
    orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
  },
} satisfies Prisma.ExpertInclude;

export function findActiveExpert(id: string, db: Db = prisma): Promise<ExpertRecord | null> {
  return db.expert.findFirst({
    where: { id, deletedAt: null },
    include: EXPERT_INCLUDE,
  });
}

export async function isExpertActive(id: string, db: Db = prisma): Promise<boolean> {
  return (
    (await db.expert.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    })) !== null
  );
}

export function createExpert(data: Required<ExpertProfileData>, db: Db = prisma): Promise<Expert> {
  return db.expert.create({ data });
}

export function updateExpert(
  id: string,
  data: ExpertProfileData,
  db: Db = prisma,
): Promise<Expert> {
  return db.expert.update({ where: { id }, data });
}

// The sector IDs linked to the expert, leaving out deleted links.
export async function findActiveSectorIds(expertId: string, db: Db = prisma): Promise<number[]> {
  const links = await db.expertSector.findMany({
    where: { expertId, deletedAt: null },
    select: { sectorId: true },
  });
  return links.map((link) => link.sectorId);
}

export async function addExpertSectors(
  expertId: string,
  sectorIds: number[],
  db: Db = prisma,
): Promise<void> {
  if (sectorIds.length > 0) {
    await db.expertSector.createMany({
      data: sectorIds.map((sectorId) => ({ expertId, sectorId })),
    });
  }
}

export async function softDeleteExpertSectors(
  expertId: string,
  sectorIds: number[],
  db: Db = prisma,
): Promise<void> {
  if (sectorIds.length > 0) {
    await db.expertSector.updateMany({
      where: { expertId, sectorId: { in: sectorIds }, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }
}

// Sets the compliance a CO recorded, and clears expiring_soon in the same write.
export async function setExpertCompliance(
  id: string,
  data: ComplianceData,
  db: Db = prisma,
): Promise<void> {
  await db.expert.update({
    where: { id },
    data: { ...data, expiringSoon: false },
  });
}
