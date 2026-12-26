import type { Prisma } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type {
  ComplianceData,
  ExpertRate,
  ExpertRecord,
  ExpertTimeZone,
  ExpiryCandidate,
  FindExpertsInput,
  FindExpiryCandidatesInput,
} from '../types/experts.types.js';
import { prisma } from './prisma.js';

const VIEW = { id: true, name: true, slug: true } as const;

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

export async function setExpertCompliance(
  id: string,
  data: ComplianceData,
  db: Db = prisma,
): Promise<void> {
  await db.expert.update({ where: { id }, data: { ...data, expiringSoon: false } });
}

// Pages by ID, not offset: the job changes rows as it goes, which would shift an offset.
export function findExpiryCandidates(
  { afterId, take }: FindExpiryCandidatesInput,
  db: Db = prisma,
): Promise<ExpiryCandidate[]> {
  return db.expert.findMany({
    where: {
      deletedAt: null,
      ...(afterId && { id: { gt: afterId } }),
      OR: [{ conflictCheckPassed: true, termsSignedAt: { not: null } }, { expiringSoon: true }],
    },
    select: { id: true, termsSignedAt: true, conflictCheckPassed: true, expiringSoon: true },
    orderBy: { id: 'asc' },
    take,
  });
}

// Only if compliance is unchanged since it was read, so one a CO just renewed isn't flagged.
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

export function findActiveExpertTimeZone(
  id: string,
  db: Db = prisma,
): Promise<ExpertTimeZone | null> {
  return db.expert.findFirst({ where: { id, deletedAt: null }, select: { timeZone: true } });
}

export function findActiveExpertRate(id: string, db: Db = prisma): Promise<ExpertRate | null> {
  return db.expert.findFirst({
    where: { id, deletedAt: null },
    select: { hourlyRate: true, currency: true },
  });
}
