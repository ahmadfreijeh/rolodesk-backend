# TASK-014: Expert profile and employment history

> **Changed on 2026-12-26.** The routes that create and edit experts, and add, edit and remove their roles, are removed because the UI doesn't use them. The steps below that call them no longer apply. `GET /experts/:id` stays.

- **Status:** Done
- **Depends on:** TASK-011, TASK-012
- **Sources:** [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md), [T007](../../engineering/tdr/T007-soft-delete.md)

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
  - `POST /experts` and `PATCH /experts/:id`: `requireRole('RA')`. The body holds the profile fields and `sectorIds` (at least one). They can't set the compliance fields or `expiring_soon`.
  - `GET /experts/:id`: `requireRole('RA', 'PM', 'CO')`. Returns the profile, sectors, and the roles that aren't deleted, each marked current or past.
  - On edit, `sectorIds` replaces the list. In one transaction, the service soft deletes the links that were dropped and adds the new ones. An unknown sector ID throws `RuleBroken` (422).
- **Employment routes,** all `requireRole('RA')`:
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
  - A PM or CO gets 403 on every write and 200 on `GET /experts/:id`.

## Decisions

- Sectors are sent as a list of IDs on the expert body and replace the old list. At least one is required.
- Each role has `start_date` (required) and `end_date`. No end date means current. `is_current` is dropped.
- Roles have their own endpoints and can be soft deleted.
- No deletes for experts in this phase.

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma` (`Expert`, `ExpertSector`, `Employment`)
  - `prisma/migrations/20261225231255_experts/migration.sql` (tables, plus hand-written `CHECK`s and the partial unique index on `expert_sectors`)
  - `src/lib/currency.ts`
  - `src/lib/dates.ts`
  - `src/types/experts.types.ts`
  - `src/types/db.types.ts` (`RunInTransaction`)
  - `src/schemas/experts.schema.ts`
  - `src/repositories/prisma.ts` (`inTransaction`)
  - `src/repositories/experts.repository.ts`
  - `src/repositories/employments.repository.ts`
  - `src/repositories/sectors.repository.ts` (`countSectors`)
  - `src/repositories/companies.repository.ts` (`companyExists`)
  - `src/services/experts.service.ts`
  - `src/middleware/validate.ts` (`validateParams`)
  - `src/controllers/experts.controller.ts`
  - `src/routes/experts.route.ts`
  - `src/app.ts`
- **Checks:** lint pass, typecheck pass, tests pass (28, none new)
- **Tests written:** None
- **API file:** added `POST /experts`, `GET` and `PATCH /experts/{id}`, `POST /experts/{id}/employments`, `PATCH` and `DELETE /experts/{id}/employments/{employmentId}`, the `Expert` and `Employment` schemas and an `Experts` tag

**Choices made while building** (not spelled out in the task)

- All profile fields are required on create. `bio` may be an empty string.
- On `PATCH /experts/:id`, `hourlyRate` and `currency` must be sent together (400 otherwise), so Zod can always check the rate against its currency.
- On `PATCH` of a role, if only one date is sent it is checked against the stored one, and a bad pair still gives 400.
- A path ID that isn't a UUID gives 400.
- `hourlyRate` is returned as a number. Dates are returned as `YYYY-MM-DD`.

**Manual test steps**

1. Setup: `npx prisma migrate dev` and `npm run seed`. Sign in as `ra@`, `pm@` and `co@rolodesk.local`. Note two sector IDs from `GET /sectors` and a company ID from `GET /companies`.
2. As RA, `POST /experts` with name, email, phone, country, bio, `hourlyRate: 300`, `currency: "EUR"` and the two sector IDs. Expected: 201. `GET /experts/:id` shows both sectors.
3. `POST /experts` with `hourlyRate: 12.3456, currency: "KWD"`, then `hourlyRate: 10.5, currency: "JPY"`. Expected: 400 on `hourlyRate` for both. `12.345` KWD gives 201.
4. `POST /experts` with `currency: "XYZ"`. Expected: 400. With `sectorIds: [999999]`. Expected: 422 `RuleBroken`.
5. `PATCH /experts/:id` with `sectorIds: []`. Expected: 400. With only one of the two sectors: 200, and in psql the other `expert_sectors` row has `deleted_at` set.
6. `PATCH /experts/:id` with only `hourlyRate`. Expected: 400 "Send hourlyRate and currency together".
7. `POST /experts/:id/employments` with `companyId`, `jobTitle`, `startDate: "2020-01-01"`. Expected: 201 with `current: true`.
8. Send `endDate: "2019-01-01"` with `startDate: "2020-01-01"`. Expected: 400. Send `companyId: 99999999`. Expected: 422.
9. `PATCH /experts/:id/employments/:employmentId` with `endDate: "2023-06-30"`. Expected: 200 with `current: false`.
10. `DELETE /experts/:id/employments/:employmentId`. Expected: 204. `GET /experts/:id` no longer shows it, and `deleted_at` is set in psql.
11. The same delete with another expert's ID in the path. Expected: 404.
12. As PM and as CO, try every write above. Expected: 403. `GET /experts/:id` as PM and CO: 200.
