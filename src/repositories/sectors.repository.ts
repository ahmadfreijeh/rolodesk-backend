import type { Db } from '../types/db.types.js';
import type { SectorView } from '../types/sectors.types.js';
import { prisma } from './prisma.js';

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
