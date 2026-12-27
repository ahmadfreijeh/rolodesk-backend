# TASK-012: Companies and sectors tables with a starter list

> **Removed on 2026-12-26.** The companies and sectors seeders and their starter lists are gone. `npm run seed` only adds roles and users; other data will come from the import of the old CRM export. The seeding steps below no longer apply.

- **Status:** Done
- **Depends on:** TASK-007
- **Sources:** [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md)

## What

The `companies` and `sectors` tables with a migration, and a seeder that loads a starter list of each.

## Why

Experts, employment history and restricted companies all pick from these lists (PRD 03). The import from the old CRM isn't built yet, so a seeder fills the lists for now.

## How

- `prisma/schema.prisma`, mapped to snake_case as in database.md:
  - `companies`: `id` int PK, `name` text, `slug` text unique, `created_at`, `updated_at`. No `deleted_at` (companies can't be removed in version 1).
  - `sectors`: `id` int PK, `name` text unique, `slug` text unique, `created_at`, `updated_at`.
- A slug helper in `src/lib/slug.ts` makes a URL-safe slug from a name and adds `-2`, `-3` and so on if it's taken (database.md, Common columns). TASK-013 uses it too.
- Starter data in `prisma/seeders/data/` as JSON: sectors and companies.
- `prisma/seeders/companies.seeder.ts` and `sectors.seeder.ts` upsert by slug, so running the seed twice adds no duplicates. Hook them into `prisma/seed.ts`.
- **Done when:**
  - `npx prisma migrate dev` applies cleanly and `npm run seed` loads the starter list.
  - Running `npm run seed` twice gives the same row counts.

## Decisions

- A seeder with a starter list fills companies and sectors until the import is built.
- No `company_aliases` table in this phase: other names for a company are left out for now (user decision, 2026-12-26).

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma`
  - `prisma/migrations/20261225225357_lookup_tables/migration.sql`
  - `src/lib/slug.ts`
  - `src/types/slug.types.ts`
  - `src/types/companies.types.ts`
  - `src/types/sectors.types.ts`
  - `src/repositories/companies.repository.ts`
  - `src/repositories/sectors.repository.ts`
  - `prisma/seeders/companies.seeder.ts`
  - `prisma/seeders/sectors.seeder.ts`
  - `prisma/seeders/data/companies.json`
  - `prisma/seeders/data/sectors.json`
  - `prisma/seed.ts`
  - Docs updated to drop aliases: PRD 01, PRD 03, `database.md`, TASK-013, TASK-016
- **Checks:** lint pass, typecheck pass, tests pass (28, none new)
- **Tests written:** None
- **API file:** No change (no endpoints in this task; `docs/api/openapi.json` matches all routes)

**Manual test steps**

1. Setup: Postgres running, `.env` set, on this branch.
2. Run `npx prisma migrate dev`. Expected: it applies cleanly and creates `companies` and `sectors`, with no `company_aliases` table.
3. Run `npm run seed`. Expected: it prints `Sectors: 14` and `Companies: 18`.
4. Count the rows: `SELECT count(*) FROM companies;` gives 18 and `SELECT count(*) FROM sectors;` gives 14.
5. Run `npm run seed` again and count again. Expected: still 18 and 14.
6. Check the slugs: `SELECT name, slug FROM companies WHERE name = 'Nestlé';` gives `nestle`. `SELECT slug FROM sectors WHERE name = 'Aerospace and Defence';` gives `aerospace-and-defence`.
7. Check the slug rules: inserting a second sector named `Automotive` fails on the unique `name`. Inserting a company with slug `shell` fails on the unique `slug`.
