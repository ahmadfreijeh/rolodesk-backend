# TASK-012: Companies, aliases and sectors tables with a starter list

- **Status:** To do
- **Depends on:** TASK-007
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md)

## What

The `companies`, `company_aliases` and `sectors` tables with a migration, and a seeder that loads a starter list of each.

## Why

Experts, employment history and restricted companies all pick from these lists (PRD 03). The import from the old CRM isn't built yet, so a seeder fills the lists for now.

## How

- `prisma/schema.prisma`, mapped to snake_case as in database.md:
  - `companies`: `id` int PK, `name` text, `slug` text unique, `created_at`, `updated_at`. No `deleted_at` (companies can't be removed in version 1).
  - `company_aliases`: `id` uuid PK, `company_id` int FK → `companies`, `name` text, `created_at`, `updated_at`.
  - `sectors`: `id` int PK, `name` text unique, `slug` text unique, `created_at`, `updated_at`.
- Foreign keys use `ON DELETE RESTRICT` (T007).
- A hand-written migration step adds a unique index on `lower(company_aliases.name)`, so one other name matches only one company.
- A slug helper in `src/lib/slug.ts` makes a URL-safe slug from a name and adds `-2`, `-3` and so on if it's taken (database.md, Common columns). TASK-013 uses it too.
- Starter data in `prisma/seeders/data/` as JSON: sectors, and companies with their other names.
- `prisma/seeders/companies.seeder.ts` and `sectors.seeder.ts` upsert by slug, so running the seed twice adds no duplicates. Hook them into `prisma/seed.ts`.
- **Done when:**
  - `npx prisma migrate dev` applies cleanly and `npm run seed` loads the starter list.
  - Running `npm run seed` twice gives the same row counts.
  - Inserting the alias `acme` when `Acme` already exists fails with a unique violation.

## Decisions

- A seeder with a starter list fills companies and sectors until the import is built.

## Open questions

- None
