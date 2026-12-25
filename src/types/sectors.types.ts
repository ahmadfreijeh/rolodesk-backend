export interface UpsertSectorInput {
  name: string;
  slug: string;
}

// One sector in prisma/seeders/data/sectors.json.
export interface SectorSeed {
  name: string;
}
