import type { Sector } from '@prisma/client';
import type { Db } from '../types/db.types.js';
import type { UpsertSectorInput } from '../types/sectors.types.js';
import { prisma } from './prisma.js';

export function upsertSectorBySlug(input: UpsertSectorInput, db: Db = prisma): Promise<Sector> {
  return db.sector.upsert({
    where: { slug: input.slug },
    create: { name: input.name, slug: input.slug },
    update: { name: input.name },
  });
}
