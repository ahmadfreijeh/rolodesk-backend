# TASK-020: Demo data: 10 experts, clients and projects

- **Status:** To do
- **Depends on:** TASK-015, TASK-017, TASK-019
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [TASK-007](done/TASK-007-seeder.md)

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

## Open questions

- None
