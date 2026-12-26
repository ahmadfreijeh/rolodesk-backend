import type { Sector } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { SectorView, UpsertSectorInput } from '../types/sectors.types.js';
import { prisma } from './prisma.js';

export function upsertSectorBySlug(input: UpsertSectorInput, db: Db = prisma): Promise<Sector> {
  return db.sector.upsert({
    where: { slug: input.slug },
    create: { name: input.name, slug: input.slug },
    update: { name: input.name },
  });
}

// Every sector, by name A to Z.
export function findAllSectors(db: Db = prisma): Promise<SectorView[]> {
  return db.sector.findMany({
    select: { id: true, name: true, slug: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
}

// How many of the given sector IDs exist.
export function countSectors(ids: number[], db: Db = prisma): Promise<number> {
  return db.sector.count({ where: { id: { in: ids } } });
}

// The sector's ID by slug, or null if there is none.
export async function findSectorIdBySlug(slug: string, db: Db = prisma): Promise<number | null> {
  const sector = await db.sector.findUnique({ where: { slug }, select: { id: true } });
  return sector?.id ?? null;
}
