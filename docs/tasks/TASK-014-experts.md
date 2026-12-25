# TASK-014: Expert profile and employment history

- **Status:** To do
- **Depends on:** TASK-011, TASK-012
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [T007](../engineering/tdr/T007-soft-delete.md)

## What

The `experts`, `expert_sectors` and `employments` tables, with routes to create, view and edit an expert's profile and sectors, and to add, edit and remove roles in their employment history.

## Why

Experts are the core record that the pipeline and calls depend on (PRD 03). The restricted company check reads their current roles (PRD 02).

## How

- **Tables** (database.md, Experts):
  - `experts`: `id` uuid, `name`, `email`, `phone`, `country`, `bio`, `hourly_rate` numeric(15,3), `currency` char(3), `terms_signed_at` date null, `conflict_check_passed` bool null, `compliance_recorded_by_id` uuid FK → `users` null, `compliance_recorded_at` null, `expiring_soon` bool default false, `deleted_at`, timestamps. `CHECK (hourly_rate >= 0)`. The compliance columns and `expiring_soon` are added now, but TASK-015 and the daily job set them.
  - `expert_sectors`: `id` uuid, `expert_id` FK, `sector_id` FK, `deleted_at`, timestamps. A partial unique index on `(expert_id, sector_id) WHERE deleted_at IS NULL`.
  - `employments`: `id` uuid, `expert_id` FK, `company_id` int FK → `companies`, `job_title`, `start_date` date not null, `end_date` date null, `deleted_at`, timestamps. `CHECK (end_date IS NULL OR end_date >= start_date)`. A role with no `end_date` is current.
- **Currency:** `src/lib/currency.ts` holds the ISO 4217 codes and their decimals. Zod rejects an unknown currency, and a rate with more decimals than its currency allows (database.md, Calls and billing).
- **Profile routes:**
  - `POST /experts` and `PATCH /experts/:id`: `requireRole('RA', 'PM')`. The body holds the profile fields and `sectorIds` (at least one). They can't set the compliance fields or `expiring_soon`.
  - `GET /experts/:id`: `requireRole('RA', 'PM', 'CO')`. Returns the profile, sectors, and the roles that aren't deleted, each marked current or past.
  - On edit, `sectorIds` replaces the list. In one transaction, the service soft deletes the links that were dropped and adds the new ones. An unknown sector ID throws `RuleBroken` (422).
- **Employment routes,** all `requireRole('RA', 'PM')`:
  - `POST /experts/:id/employments`: `companyId`, `jobTitle`, `startDate`, optional `endDate`.
  - `PATCH /experts/:id/employments/:employmentId`: the same fields.
  - `DELETE /experts/:id/employments/:employmentId`: soft deletes the role. Returns 204.
  - Zod rejects an `endDate` before `startDate` (400). An unknown company throws `RuleBroken` (422). An unknown expert or role, or a role that belongs to another expert, throws `NotFound` (404).
- No delete route for experts.
- **Done when:**
  - Creating an expert with a rate of `300` EUR and two sectors returns 201, and `GET` shows both sectors.
  - A rate of `12.3456` KWD, or `10.5` JPY, returns 400.
  - Editing with `sectorIds: []` returns 400. Editing with one of the two sectors soft deletes the other link.
  - A role with no end date shows as current. Setting an end date shows it as past. Deleting it hides it and sets `deleted_at`.
  - A CO gets 403 on every write and 200 on `GET /experts/:id`.

## Decisions

- Sectors are sent as a list of IDs on the expert body and replace the old list. At least one is required.
- Each role has `start_date` (required) and `end_date`. No end date means current. `is_current` is dropped.
- Roles have their own endpoints and can be soft deleted.
- No deletes for experts in this phase.

## Open questions

- None
