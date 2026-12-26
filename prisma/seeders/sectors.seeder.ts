import { readFile } from 'node:fs/promises';
import { slugify } from '../../src/lib/slug.js';
import { upsertSectorBySlug } from '../../src/repositories/sectors.repository.js';
import type { SectorSeed } from '../../src/types/sectors.types.js';

// Upserts the starter list of sectors by slug (PRD 03), so running it again
// adds no duplicates.
export async function seedSectors(): Promise<void> {
  const file = new URL('./data/sectors.json', import.meta.url);
  const sectors = JSON.parse(await readFile(file, 'utf8')) as SectorSeed[];
  for (const sector of sectors) {
    await upsertSectorBySlug({ name: sector.name, slug: slugify(sector.name) });
  }
  console.log(`Sectors: ${sectors.length}`);
}
