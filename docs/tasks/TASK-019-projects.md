# TASK-019: Projects with a logged budget

- **Status:** To do
- **Depends on:** TASK-013, TASK-017, TASK-018
- **Sources:** [PRD 01](../prd/01-login-roles-access.md), [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

The `projects` and `project_restricted_companies` tables, with routes to create, view, list and edit a project. Every change to the budget writes a log row.

## Why

Every pipeline belongs to a project, which holds the brief, the restricted companies and the call budget (PRD 03). Every budget change must be logged with who, when, the old value and the new value.

## How

- **Tables** (database.md, Clients and projects):
  - `projects`: `id` uuid, `account_id` FK, `main_contact_id`, `owner_id` FK → `users`, `brief`, `call_budget_credits` numeric(10,2), `status` (enum Open, Closed, default Open), `deleted_at`, timestamps. A composite FK `(account_id, main_contact_id) → contacts(account_id, id)`. `CHECK (call_budget_credits >= 0)`.
  - `project_restricted_companies`: `id` uuid, `project_id` FK, `company_id` FK, `deleted_at`, timestamps. A partial unique index on `(project_id, company_id) WHERE deleted_at IS NULL`.
- **Routes:**
  - `POST /projects`: `requireRole('PM')`. Body: `accountId`, `mainContactId`, `brief`, `callBudgetCredits` (up to 2 decimals) and `restrictedCompanyIds`. The creator becomes `owner_id`.
  - `PATCH /projects/:id`: `requireRole('PM')`. The same fields except `accountId`. The service throws `Forbidden` (403) if the user isn't the owner.
  - `GET /projects` (paged) and `GET /projects/:id`: `requireRole('RA', 'PM', 'CO')`.
- A main contact from another account throws `RuleBroken` (422). The composite FK backs this up.
- `restrictedCompanyIds` replaces the list. Dropped links are soft deleted in the same transaction. Experts already on the pipeline aren't touched.
- **Budget log:** when an edit changes `callBudgetCredits`, the service writes a log row in the same transaction: `action = 'project.budget'`, `entity = 'projects'`, the project ID, `before = { callBudgetCredits }` and `after = { callBudgetCredits }`, with the user and request ID (TASK-018). No row is written on create, or when the budget stays the same.
- No delete route. TASK-020 handles status changes and handovers.
- **Done when:**
  - A PM creates a project with a budget of 2.5 and becomes its owner.
  - Another PM gets 403 on `PATCH`. An RA gets 403 on both create and edit.
  - A contact from another account returns 422.
  - Dropping a restricted company soft deletes its link.
  - Changing the budget from 10 to 12.5 writes one log row with `before` 10 and `after` 12.5. Editing only the brief writes none. If the update fails, no log row is left.

## Decisions

- Restricted companies can change while the project is Open. Existing pipeline entries are left alone and are checked again at Proposed.
- The budget can change only while the project is Open. TASK-020 enforces this, because it makes Closed projects read-only.
- No deletes in this phase.

## Open questions

- None
