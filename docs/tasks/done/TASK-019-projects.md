# TASK-019: Projects: list, details and update

- **Status:** Done
- **Depends on:** TASK-013, TASK-017
- **Sources:** [PRD 01](../../prd/01-login-roles-access.md), [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

## What

The `projects` and `project_restricted_companies` tables, and routes to list, view and update a project: its details, status and budget. A closed project is read-only.

## Why

Every pipeline belongs to a project, which holds the brief, the restricted companies and the call budget (PRD 03). Every budget change must be logged with who, when, the old value and the new value. A closed project is read-only, and the owning PM can reopen it. Projects come from the seeder (TASK-020) for now and from an import later, so there is no create route.

## How

- **Tables** (database.md, Clients and projects):
  - `projects`: `id` uuid, `account_id` FK, `main_contact_id`, `owner_id` FK → `users`, `brief`, `call_budget_credits` numeric(10,2), `status` (enum Open, Closed, default Open), `deleted_at`, timestamps. A composite FK `(account_id, main_contact_id) → contacts(account_id, id)`. `CHECK (call_budget_credits >= 0)`.
  - `project_restricted_companies`: `id` uuid, `project_id` FK, `company_id` FK, `deleted_at`, timestamps. A partial unique index on `(project_id, company_id) WHERE deleted_at IS NULL`.
- **Routes:**
  - `GET /projects` (paged, optional `?status`) and `GET /projects/:id`: `requireRole('RA', 'PM')`. An unknown project throws `NotFound` (404).
  - `PATCH /projects/:id` (removed for now, see Decisions): `requireRole('PM')`. Body, every field optional: `mainContactId`, `brief`, `restrictedCompanyIds`, `callBudgetCredits` (up to 2 decimals) and `status` (`Open` or `Closed`). The service throws `Forbidden` (403) if the user isn't the owner.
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
- `PATCH /projects/:id` is removed for now: in this phase projects come from the seeder (TASK-020) and only pipeline entries change through the API. The update rules and the edit items in Done when wait until it comes back. `assertProjectOpen` stays, because the pipeline uses it.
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
  - `src/repositories/clients.repository.ts` (`isContactInAccount`, used by the projects seeder)
  - `src/services/projects.service.ts` (incl. `assertProjectOpen`)
  - `src/schemas/projects.schema.ts`
  - `src/controllers/projects.controller.ts`
  - `src/routes/projects.route.ts`
  - `src/app.ts` (registers `projectsRouter`)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (existing 33; prettier fixed once on the new route file)
- **Tests written:** None (skipped)
- **API file:** added `GET /projects`, `GET /projects/{id}` (`PATCH /projects/{id}` was added, then removed with the route), the `Project` schema and the Projects tag. All other routes checked against `src/routes/`: no other change.
- **Notes:** `PATCH /projects/:id` and the helpers only it used (`assertContactInAccount`, `assertCompaniesExist`, `countCompanies`, the restricted company writes) are removed for now (see Decisions). The budget change log is not built (see Decisions).

**Manual test steps**

1. Setup: run `npx prisma migrate dev` and `npm run seed` (it adds 10 demo projects, 3 of them Closed). Note the printed passwords and sign in as `pm@`, `ra@` and `co@` (`POST /auth/login`).
2. `GET /projects` as RA and PM: 200, the projects are listed. As CO: 403. `GET /projects?status=Closed` lists only the 3 closed ones. `?status=Foo` returns 400.
3. `GET /projects/<id>`: 200 with `account`, `mainContact`, `owner` and `restrictedCompanies`. `GET /projects/<random uuid>`: 404 "Project not found". `GET /projects/abc`: 400.
4. `PATCH /projects/<id>` as any role: 404 (the route is removed for now).
