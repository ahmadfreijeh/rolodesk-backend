import type { IsSlugTaken } from '../types/slug.types.js';

// URL-safe slug from a name: "Acme Motors GmbH" → "acme-motors-gmbh".
// Accents are dropped ("Nestlé" → "nestle") and anything that isn't a letter
// or digit becomes one dash (database.md, Common columns).
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug === '') {
    throw new Error(`Cannot make a slug from "${name}"`);
  }
  return slug;
}

// slugify(name), with -2, -3 and so on added while the slug is taken:
// "acme-motors", then "acme-motors-2".
export async function uniqueSlug(name: string, isTaken: IsSlugTaken): Promise<string> {
  const base = slugify(name);
  let slug = base;
  for (let n = 2; await isTaken(slug); n++) {
    slug = `${base}-${n}`;
  }
  return slug;
}
