import type { Expert, Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type {
  ComplianceData,
  ExpertProfileData,
  ExpertRate,
  ExpertRecord,
  ExpertSeedData,
  ExpiryCandidate,
  FindExpertsInput,
} from '../types/experts.types.js';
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
  return db.expert.findFirst({ where: { id, deletedAt: null }, include: EXPERT_INCLUDE });
}

export async function isExpertActive(id: string, db: Db = prisma): Promise<boolean> {
  return (
    (await db.expert.findFirst({ where: { id, deletedAt: null }, select: { id: true } })) !== null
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
  await db.expert.update({ where: { id }, data: { ...data, expiringSoon: false } });
}

// The experts the daily job has to look at: those with a passed check and a
// terms date, and those who still have the badge.
export function findExpiryCandidates(db: Db = prisma): Promise<ExpiryCandidate[]> {
  return db.expert.findMany({
    where: {
      deletedAt: null,
      OR: [{ conflictCheckPassed: true, termsSignedAt: { not: null } }, { expiringSoon: true }],
    },
    select: { id: true, termsSignedAt: true, conflictCheckPassed: true, expiringSoon: true },
    orderBy: { id: 'asc' },
  });
}

// Sets the badge only if compliance is still as it was read, so one a CO has
// just renewed isn't flagged. Returns whether the badge was set.
export async function setExpiringSoon(
  { id, termsSignedAt, conflictCheckPassed }: ExpiryCandidate,
  db: Db = prisma,
): Promise<boolean> {
  const { count } = await db.expert.updateMany({
    where: { id, termsSignedAt, conflictCheckPassed, deletedAt: null },
    data: { expiringSoon: true },
  });
  return count > 0;
}

export async function clearExpiringSoon(ids: string[], db: Db = prisma): Promise<void> {
  if (ids.length > 0) {
    await db.expert.updateMany({
      where: { id: { in: ids }, deletedAt: null },
      data: { expiringSoon: false },
    });
  }
}

// One page of experts, by name A to Z, and the total. name and company match
// partially and in any case; company matches any non-deleted role, current or
// past; sector is a slug. Deleted experts, roles and sector links never match.
export async function findExperts(
  { name, company, sector, skip, take }: FindExpertsInput,
  db: Db = prisma,
): Promise<{ items: ExpertRecord[]; total: number }> {
  const where: Prisma.ExpertWhereInput = {
    deletedAt: null,
    ...(name && { name: { contains: name, mode: 'insensitive' } }),
    ...(company && {
      employments: {
        some: { deletedAt: null, company: { name: { contains: company, mode: 'insensitive' } } },
      },
    }),
    ...(sector && { sectors: { some: { deletedAt: null, sector: { slug: sector } } } }),
  };
  const [items, total] = await Promise.all([
    db.expert.findMany({
      where,
      include: EXPERT_INCLUDE,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.expert.count({ where }),
  ]);
  return { items, total };
}

// Seeders only (TASK-020): writes the expert with a fixed ID, so a re-run
// updates it instead of adding another.
export async function upsertExpertById(
  id: string,
  data: ExpertSeedData,
  db: Db = prisma,
): Promise<void> {
  await db.expert.upsert({ where: { id }, create: { id, ...data }, update: data });
}

// Seeders only (TASK-020): links the expert to a sector with a fixed link ID.
export async function upsertExpertSectorById(
  id: string,
  expertId: string,
  sectorId: number,
  db: Db = prisma,
): Promise<void> {
  const data = { expertId, sectorId };
  await db.expertSector.upsert({ where: { id }, create: { id, ...data }, update: data });
}

// The non-deleted expert's current rate and currency, or null.
export function findActiveExpertRate(id: string, db: Db = prisma): Promise<ExpertRate | null> {
  return db.expert.findFirst({
    where: { id, deletedAt: null },
    select: { hourlyRate: true, currency: true },
  });
}
