export interface UpsertCompanyInput {
  name: string;
  slug: string;
}

// One company in prisma/seeders/data/companies.json.
export interface CompanySeed {
  name: string;
}
