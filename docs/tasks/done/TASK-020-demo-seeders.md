# TASK-020: Demo data: 10 experts, clients and projects

> **Removed on 2026-12-26.** The demo seeders this task added are gone. `npm run seed` only adds roles and users; other data will come from the import of the old CRM export. The seeding steps below no longer apply.

- **Status:** Done
- **Depends on:** TASK-015, TASK-017, TASK-019
- **Sources:** [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md), [TASK-007](TASK-007-seeder.md)

## What

Three new seeders, `experts`, `clients` and `projects`, that each add 10 records of realistic demo data.

## Why

There are no create routes for clients or projects, and the import isn't built yet. The UI needs data to show and test against before the import exists.

## How

- **Files:** `prisma/seeders/experts.seeder.ts`, `clients.seeder.ts` and `projects.seeder.ts`. Their data lives in JSON files in `prisma/seeders/data/` (`experts.json`, `clients.json`, `projects.json`), like the companies seeder.
- **Runner:** add the three to `SEEDERS` in `prisma/seed.ts`, after `companies`, in this order: `experts`, `clients`, `projects`. `npm run seed -- experts` runs one on its own, as today.
- **Running again:** each record in the JSON has a fixed UUID, and the seeder upserts by that ID, so a second run adds no duplicates. Child rows (employments, sectors, contacts, restricted companies) are replaced for that record.
- **Lookups:** sectors and companies are named by slug in the JSON, and the owner by email (`pm@rolodesk.local`). A missing one fails with a clear message that says which seeder to run first.
- Seeders go through the repositories, not raw SQL.
- **Experts (10):**
  - Each has a name, email, phone, country, bio, hourly rate and currency, one or two sectors, and one to three jobs.
  - A mix of compliance states: about half complete, some with a failed conflict check, some with terms older than a year, and some with nothing recorded. Terms dates are set relative to today, so they don't go stale. Compliance is recorded by `co@rolodesk.local`.
  - Some have a current job (no end date) and some only past ones.
- **Clients (10):** accounts across all three types (consulting, fund, corporate), each with one to three contacts.
- **Projects (10):**
  - Each on a seeded client, with a main contact from that client, owned by the seeded PM, with a brief and a call budget (some with decimals, such as 2.5).
  - Two or three are Closed, the rest Open.
  - Some have restricted companies. At least one restricts a company where a seeded expert currently works, so the restricted company rule (TASK-021) can be tried in the UI.
- **Done when:**
  - `npm run seed` on a migrated database adds 10 experts, 10 clients and 10 projects, with their child rows.
  - Running it again leaves the same counts.
  - The expert list shows both `complete` and `not_complete` compliance.
  - `GET /clients` and `GET /projects` show the seeded data.
  - With `NODE_ENV=production`, it still refuses to run.

## Decisions

- Demo data is for development and UI testing only. The import replaces it later.
- No pipeline entries are seeded. They are added through the API (TASK-021).
- "Replaced" child rows: every child row (employment, expert sector, contact, restricted company) also has a fixed UUID in the JSON and is upserted by it. A re-run changes nothing and deletes nothing (T007).

## Open questions

- None

## QA

- **Built:**
  - `prisma/seeders/data/experts.json`, `clients.json`, `projects.json` (fixed UUIDs for every record and child row)
  - `prisma/seeders/experts.seeder.ts`, `clients.seeder.ts`, `projects.seeder.ts`
  - `prisma/seed.ts` (adds `experts`, `clients`, `projects` after `companies`)
  - `src/types/experts.types.ts` (`ExpertSeed`, `ExpertSeedData`), `src/types/clients.types.ts` (`ClientSeed`), `src/types/projects.types.ts` (`ProjectSeed`, `ProjectSeedData`)
  - `src/repositories/experts.repository.ts` (`upsertExpertById`, `upsertExpertSectorById`)
  - `src/repositories/employments.repository.ts` (`upsertEmploymentById`)
  - `src/repositories/clients.repository.ts` (`upsertClientAccountById`, `upsertContactById`)
  - `src/repositories/projects.repository.ts` (`upsertProjectById`, `upsertRestrictedCompanyById`)
  - `src/repositories/sectors.repository.ts` (`findSectorIdBySlug`), `src/repositories/companies.repository.ts` (`findCompanyIdBySlug`)
- **Checks:** lint pass, typecheck pass (also the seeders, checked on their own), tests pass (existing 33)
- **Tests written:** None (skipped)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - Data: 10 experts (5 complete; 2 failed conflict check; 2 terms over a year old; 1 nothing recorded), 16 expert sectors, 17 roles; 10 clients (all three types), 18 contacts; 10 projects (3 Closed, budgets incl. 2.5 and 7.25), 8 restricted company links.
  - Project "Battery supply chain in Europe" restricts Volkswagen Group, where Helena Fischer currently works (also Airbus / Claire Dubois on the wide-body project).
  - A re-run doesn't touch `deleted_at`: a seeded row soft deleted through the API stays deleted. `complianceRecordedAt` is set to the run time, and the terms dates move with today.
  - Already checked locally: `npm run seed -- experts clients projects` twice gave the same counts; `NODE_ENV=production` refused; the API lists showed the data; adding Helena to the Volkswagen project returned 422.

**Manual test steps**

1. Setup: a migrated database (`npx prisma migrate dev`). Run `npm run seed` (it also prints new passwords for the four seeded accounts). Output ends with `Experts: 10`, `Clients: 10`, `Projects: 10`.
2. Run `npm run seed` again: the same output, and the counts of experts, clients, contacts, projects and their child rows don't change (for example `SELECT count(*) FROM experts`, `employments`, `contacts`, `project_restricted_companies`).
3. `npm run seed -- experts` runs only the experts seeder.
4. As `ra@`, `GET /experts?pageSize=100`: the 10 demo experts, with both `complete` and `not_complete` compliance, some with a current role and some with only past roles.
5. `GET /clients?pageSize=100`: the 10 clients, covering consulting, fund and corporate, each with 1 to 3 contacts.
6. `GET /projects?pageSize=100`: the 10 projects, 3 Closed, all owned by Seed PM, some with restricted companies.
7. `POST /projects/<Battery supply chain project id>/pipeline-entries` with Helena Fischer's ID: 422 naming Volkswagen Group.
8. On an empty database, `npm run seed -- projects` fails with a message saying to run the users, clients or companies seeder first.
9. `NODE_ENV=production npm run seed` prints "Refusing to seed: NODE_ENV is production." and adds nothing.
