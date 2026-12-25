import { readFile } from 'node:fs/promises';
import { slugify } from '../../src/lib/slug.js';
import { upsertCompanyBySlug } from '../../src/repositories/companies.repository.js';
import type { CompanySeed } from '../../src/types/companies.types.js';

// Upserts the starter list of companies by slug (PRD 03), so running it again
// adds no duplicates.
export async function seedCompanies(): Promise<void> {
  const file = new URL('./data/companies.json', import.meta.url);
  const companies = JSON.parse(await readFile(file, 'utf8')) as CompanySeed[];
  for (const seed of companies) {
    await upsertCompanyBySlug({ name: seed.name, slug: slugify(seed.name) });
  }
  console.log(`Companies: ${companies.length}`);
}
