// Says whether a slug is already used, so uniqueSlug can pick the next free one.
export type IsSlugTaken = (slug: string) => Promise<boolean>;
