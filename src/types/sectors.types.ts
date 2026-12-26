import type { Sector } from '@prisma/client';

export interface UpsertSectorInput {
  name: string;
  slug: string;
}

// One sector in prisma/seeders/data/sectors.json.
export interface SectorSeed {
  name: string;
}

// A sector as the API returns it.
export type SectorView = Pick<Sector, 'id' | 'name' | 'slug'>;
