# TASK-019: Projects: list, details and update

- **Status:** QA
- **Depends on:** TASK-013, TASK-017
- **Sources:** [PRD 01](../prd/01-login-roles-access.md), [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

The `projects` and `project_restricted_companies` tables, and routes to list, view and update a project: its details, status and budget. A closed project is read-only.

## Why

Every pipeline belongs to a project, which holds the brief, the restricted companies and the call budget (PRD 03). Every budget change must be logged with who, when, the old value and the new value. A closed project is read-only, and the owning PM can reopen it. Projects come from the seeder (TASK-020) for now and from an import later, so there is no create route.

## How

- **Tables** (database.md, Clients and projects):
  - `projects`: `id` uuid, `account_id` FK, `main_contact_id`, `owner_id` FK → `users`, `brief`, `call_budget_credits` numeric(10,2), `status` (enum Open, Closed, default Open), `deleted_at`, timestamps. A composite FK `(account_id, main_contact_id) → contacts(account_id, id)`. `CHECK (call_budget_credits >= 0)`.
  - `project_restricted_companies`: `id` uuid, `project_id` FK, `company_id` FK, `deleted_at`, timestamps. A partial unique index on `(project_id, company_id) WHERE deleted_at IS NULL`.
- **Routes:**
  - `GET /projects` (paged, optional `?status`) and `GET /projects/:id`: `requireRole('RA', 'PM', 'CO')`. An unknown project throws `NotFound` (404).
  - `PATCH /projects/:id`: `requireRole('PM')`. Body, every field optional: `mainContactId`, `brief`, `restrictedCompanyIds`, `callBudgetCredits` (up to 2 decimals) and `status` (`Open` or `Closed`). The service throws `Forbidden` (403) if the user isn't the owner.
- **Details:** `GET /projects/:id` returns the project with its account, main contact, owner and restricted companies. TASK-021 adds the pipeline to it.
- **Update rules,** in one transaction:
  - A main contact from another account throws `RuleBroken` (422). The composite FK backs this up.
  - `restrictedCompanyIds` replaces the list. Dropped links are soft deleted. Experts already on the pipeline aren't touched.
  - **Closed is read-only:** a service helper, `assertProjectOpen(project)`, throws `RuleBroken` (422) with "This project is closed". On a closed project, the only allowed change is `status: 'Open'`. The pipeline tasks reuse the helper.
- No create or delete route.
- **Done when:**
  - The list shows projects, and `?status=Closed` narrows it.
  - The details show the account, main contact, owner and restricted companies.
  - The owner edits the brief. Another PM gets 403. An RA gets 403.
  - A contact from another account returns 422.
  - Dropping a restricted company soft deletes its link.
  - The owner changes the budget from 10 to 12.5, and the details show 12.5.
  - The owner closes the project. Any other change then returns 422, including a budget change. After reopening, editing works again.

## Decisions

- Projects are seeded for now (TASK-020) and will come from an import later. No create route.
- Status changes go through `PATCH /projects/:id`, not a separate route.
- Handing a project to another PM is left out for now.
- Restricted companies can change while the project is Open. Existing pipeline entries are left alone and are checked again at Proposed.
- No deletes in this phase.
- The budget change log is dropped for now, because TASK-018 (logs table) is skipped. PRD 03 still asks for it: add it once the logs table exists.

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma` (`Project`, `ProjectRestrictedCompany`, `project_status` enum, back-relations)
  - `prisma/migrations/20261226064028_projects/migration.sql` (composite FK, budget `CHECK`, partial unique index)
  - `src/types/projects.types.ts`
  - `src/repositories/projects.repository.ts`
  - `src/repositories/clients.repository.ts` (`isContactInAccount`)
  - `src/repositories/companies.repository.ts` (`countCompanies`)
  - `src/services/projects.service.ts` (incl. `assertProjectOpen`)
  - `src/services/clients.service.ts` (`assertContactInAccount`)
  - `src/services/companies.service.ts` (`assertCompaniesExist`)
  - `src/schemas/projects.schema.ts`
  - `src/controllers/projects.controller.ts`
  - `src/routes/projects.route.ts`
  - `src/app.ts` (registers `projectsRouter`)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (existing 33; prettier fixed once on the new route file)
- **Tests written:** None (skipped)
- **API file:** added `GET /projects`, `GET /projects/{id}`, `PATCH /projects/{id}`, the `Project` schema and the Projects tag. All other routes checked against `src/routes/`: no other change.
- **Notes:** unknown `restrictedCompanyIds` return 422 "One or more companies are not on the list" (same as sectors on experts). The budget change log is not built (see Decisions).

**Manual test steps**

1. Setup: run `npx prisma migrate dev` and `npm run seed`. Note the printed passwords and sign in as `pm@`, `ra@` and `co@` (`POST /auth/login`). There's no project seeder yet (TASK-020), so insert one in SQL with two contacts on account A and one on account B:
   `INSERT INTO projects (id, account_id, main_contact_id, owner_id, brief, call_budget_credits, updated_at) VALUES (gen_random_uuid(), '<accountA>', '<contactA1>', '<pm user id>', 'Test brief', 10, now());`
   Add a second PM user (for example a copy of `pm@` with another email) for the "other PM" case.
2. `GET /projects` as RA, PM and CO: 200, the project is listed. Insert a second project with `status = 'Closed'`. Then `GET /projects?status=Closed` lists only that one. `?status=Foo` returns 400.
3. `GET /projects/<id>`: 200 with `account`, `mainContact`, `owner` and `restrictedCompanies`. `GET /projects/<random uuid>`: 404 "Project not found". `GET /projects/abc`: 400.
4. `PATCH /projects/<id>` `{ "brief": "New brief" }` as the owner PM: 200 with the new brief.
5. The same request as the other PM: 403 "Only the project owner can change it". As RA: 403.
6. `PATCH` `{ "mainContactId": "<contactB1>" }` (from account B): 422. With `"<contactA2>"`: 200, and the main contact changes.
7. `PATCH` `{ "restrictedCompanyIds": [1, 2] }`: 200, both are listed. Then `{ "restrictedCompanyIds": [2] }`: only 2 is listed, and in the DB the link for company 1 has `deleted_at` set. `{ "restrictedCompanyIds": [999999] }`: 422 "One or more companies are not on the list".
8. `PATCH` `{ "callBudgetCredits": 12.5 }` when it is 10: 200, and `GET` shows `12.5`. `{ "callBudgetCredits": 1.234 }` or `-1`: 400.
9. `PATCH` `{ "status": "Closed" }`: 200. Then `{ "brief": "x" }`: 422 "This project is closed". `{ "callBudgetCredits": 20 }`: 422. `{ "status": "Open", "brief": "x" }`: 422.
10. `PATCH` `{ "status": "Open" }`: 200. Then `{ "brief": "Works again" }`: 200.
