import { prisma } from '../../../../src/repositories/prisma.js';
import type { Db } from '../../../../src/types/db.types.js';
import type { NewExpert } from '../../../../src/types/legacy-import.types.js';

// Creates an expert with their sectors and roles. Returns its ID.
export async function createExpert(
  { sectorIds, employments, ...expert }: NewExpert,
  db: Db = prisma,
): Promise<string> {
  const { id } = await db.expert.create({
    data: {
      ...expert,
      sectors: { create: sectorIds.map((sectorId) => ({ sectorId, createdAt: expert.createdAt })) },
      employments: {
        create: employments.map((one) => ({ ...one, createdAt: expert.createdAt })),
      },
    },
    select: { id: true },
  });
  return id;
}
