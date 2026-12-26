# TASK-019: Projects: list, details and update

- **Status:** To do
- **Depends on:** TASK-013, TASK-017, TASK-018
- **Sources:** [PRD 01](../prd/01-login-roles-access.md), [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

The `projects` and `project_restricted_companies` tables, and routes to list, view and update a project: its details, status and budget. Every budget change writes a log row, and a closed project is read-only.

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
  - **Budget log:** when `callBudgetCredits` changes, write a log row: `action = 'project.budget'`, `entity = 'projects'`, the project ID, `before = { callBudgetCredits }` and `after = { callBudgetCredits }`, with the user and request ID (TASK-018). No row when the budget stays the same.
- No create or delete route.
- **Done when:**
  - The list shows projects, and `?status=Closed` narrows it.
  - The details show the account, main contact, owner and restricted companies.
  - The owner edits the brief. Another PM gets 403. An RA gets 403.
  - A contact from another account returns 422.
  - Dropping a restricted company soft deletes its link.
  - Changing the budget from 10 to 12.5 writes one log row with `before` 10 and `after` 12.5. Editing only the brief writes none. If the update fails, no log row is left.
  - The owner closes the project. Any other change then returns 422, including a budget change. After reopening, editing works again.

## Decisions

- Projects are seeded for now (TASK-020) and will come from an import later. No create route.
- Status changes go through `PATCH /projects/:id`, not a separate route.
- Handing a project to another PM is left out for now.
- Restricted companies can change while the project is Open. Existing pipeline entries are left alone and are checked again at Proposed.
- No deletes in this phase.

## Open questions

- None
