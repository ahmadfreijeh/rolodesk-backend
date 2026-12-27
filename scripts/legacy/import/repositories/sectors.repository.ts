import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';

// Adds each sector that isn't there yet, by slug. Returns every sector's ID by
// name.
export async function upsertSectors(
  sectors: { name: string; slug: string }[],
  db: Db = prisma,
): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const { name, slug } of sectors) {
    const { id } = await db.sector.upsert({
      where: { slug },
      update: {},
      create: { name, slug },
      select: { id: true },
    });
    ids.set(name, id);
  }
  return ids;
}

// Every sector's ID by name.
export async function findSectorIds(db: Db = prisma): Promise<Map<string, number>> {
  const sectors = await db.sector.findMany({ select: { id: true, name: true } });
  return new Map(sectors.map(({ id, name }) => [name, id]));
}
