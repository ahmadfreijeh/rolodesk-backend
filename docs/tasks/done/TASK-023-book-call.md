# TASK-023: Book a call

- **Status:** Done
- **Depends on:** TASK-021, TASK-022
- **Sources:** [PRD 04](../../prd/04-calls-billing.md), [PRD 02](../../prd/02-pipeline.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

## What

The `calls` table and `POST /projects/:id/pipeline-entries/:entryId/call`, which lets an RA book a call for a Selected expert within the project's budget and moves the expert to Scheduled. Each pipeline entry in `GET /projects/:id` shows its call.

## Why

PRD 04: a call can be booked only for a Selected expert on an Open project, one call per expert per project, and a booking that takes the project over its call budget is blocked. Booking moves the expert to Scheduled (PRD 02), which RAs can't do by hand.

## How

- **Table** `calls` (database.md, Pipeline and calls): `id` uuid, `pipeline_entry_id` FK, unique, `starts_at` timestamptz, `planned_minutes` int, `actual_minutes` int null, `billable_minutes` int null, `status` (enum `call_status`: Pending override, Scheduled, Completed, Void), `rate_snapshot` numeric(15,3) null, `currency_snapshot` char(3) null, `fee_amount` numeric(15,3) null, `credits` numeric(10,2) null, `expert_paid` and `client_charged` bool default false, `booked_by_id` FK → `users`, `completed_by_id` FK → `users` null, `completed_at` null, `override_by_id` FK → `users` null, `override_reason` null, `override_at` null, timestamps. No `deleted_at`. `CHECK`s: `planned_minutes > 0`, `actual_minutes > 0`. Pending override and the override and payment columns are created now but not used yet.
- **Billable time** in `src/lib/billing.ts`: round minutes up to the next 15, with a minimum of 30. Credits = billable minutes / 60. TASK-024 reuses both.
- **Where the code goes:** the projects files (route, controller, service, schema), like TASK-021 and TASK-022, plus `src/repositories/calls.repository.ts`. Types go in `src/types/projects.types.ts` (`CALL_STATUSES` and the call types).
- **Route:** `POST /projects/:id/pipeline-entries/:entryId/call` with `requireRole(ROLES.RA)`, `validateParams(pipelineEntryParams)`, `validateBody(bookCallBody)`. Body: `startsAt` (ISO 8601 UTC timestamp, must be in the future) and `plannedMinutes` (whole number, 1 to 480). Bad input returns 400.
- **Service rules,** in one transaction that locks the entry row and the project row, so two RAs can't both book past the budget:
  - The project exists and the entry is on it (`NotFound`, 404), and the project is Open (`assertProjectOpen`, 422).
  - The entry is at Selected, or it throws `RuleBroken` (422).
  - The entry has no call yet, or it throws `Conflict` (409). The unique key backs this up.
  - **Budget:** credits of Completed calls + planned credits of Scheduled calls + the new call's planned credits. Void calls are left out. If the total is more than `call_budget_credits`, it throws `RuleBroken` (422) with the total and the budget. The sum is one repository function, which TASK-026 reuses.
  - It creates the call at Scheduled with `booked_by_id`, and moves the entry to Scheduled with `updated_by_id`.
- Returns 201 with the call.
- **Call in the details:** each entry in `pipeline` of `GET /projects/:id` gains `call`, or null: `id`, `status`, `startsAt` (UTC), `plannedMinutes`, `actualMinutes`, `billableMinutes`, `credits`, `fee` (`amount`, `currency`), `bookedBy`, `completedBy` (ID and name), `completedAt`. Loaded with the pipeline, not one query per entry.
- Update `docs/api/openapi.json`.
- **Done when:**
  - An RA books a call for a Selected expert (201). The entry is now at Scheduled and `GET /projects/:id` shows its call.
  - Booking for a Sourced, Screened or Proposed expert returns 422. Booking a second call for the same entry returns 409.
  - A booking that goes over the budget returns 422. One that lands exactly on the budget works.
  - Booking on a closed project returns 422. A PM or CO gets 403.
  - A start time in the past, 0 minutes or 481 minutes returns 400.
  - `src/lib/billing.ts` gives 10 → 30, 30 → 30, 37 → 45, 61 → 75 minutes, and 45 minutes → 0.75 credits.

## Decisions

- Call routes and code live under the pipeline entry in the projects files, not in a calls module.
- The API takes and returns call times as UTC timestamps. The frontend shows them in the user's `time_zone`.
- `startsAt` must be in the future. Planned length is 1 to 480 minutes.
- Booking checks only what PRD 04 says. Compliance and restricted companies aren't checked again.
- The budget override isn't built in this phase, so a booking over the budget is simply blocked. Later it will save the call as Pending override (database.md).
- Calls show on each pipeline entry in the project details. No separate calls list.
- No log row for the move to Scheduled, because TASK-018 (logs table) is skipped (as in TASK-021 and TASK-022).

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma` (`Call`, `call_status` enum with `PendingOverride` stored as `'Pending override'`, back-relations on `User` and `PipelineEntry`)
  - `prisma/migrations/20261226080254_calls/migration.sql` (unique `pipeline_entry_id`, `CHECK`s on planned and actual minutes; applied locally)
  - `src/lib/billing.ts` (`billableMinutes`, `creditsFor`)
  - `src/types/projects.types.ts` (`CALL_STATUSES`, `CallBookingData`, `CallRecord`, `CallView`, `BookCallInput`; `call` on `PipelineEntryRecord` and `PipelineEntryView`)
  - `src/repositories/calls.repository.ts` (`hasCall`, `createCall`, `sumProjectCredits`)
  - `src/repositories/pipeline-entries.repository.ts` (entries include their call)
  - `src/repositories/projects.repository.ts` (`lockActiveProject`, `SELECT ... FOR UPDATE`)
  - `src/services/projects.service.ts` (`bookCall`, `toCallView`, `call` in `toPipelineEntryView`)
  - `src/schemas/projects.schema.ts` (`bookCallBody`)
  - `src/controllers/projects.controller.ts` (`postCall`)
  - `src/routes/projects.route.ts` (`POST /projects/:id/pipeline-entries/:entryId/call`)
  - `docs/api/openapi.json`
- **Checks:** lint pass (Prettier fixed once on `calls.repository.ts`), typecheck pass, tests pass (143, after the task-tester run)
- **Tests written:** by the task-tester agent, 110 new tests for TASK-023 to TASK-025 together (full suite 143, all pass). Real Postgres behaviour (row locks, unique key, CHECKs, rollback) isn't covered, as T006 has no test database.
  - `tests/lib/billing.test.ts`
  - `tests/schemas/projects.schema.test.ts`
  - `tests/repositories/calls.repository.test.ts`
  - `tests/services/projects.calls.service.test.ts` (booking)
  - `tests/api/calls.test.ts` (POST .../call, call in GET /projects/:id)
  - `tests/helpers/projects.fixtures.ts` (shared builders)
- **API file:** added `POST /projects/{id}/pipeline-entries/{entryId}/call` and the `Call` schema. `PipelineEntry` gains `call` (null or `Call`), and its examples show `call: null`. All other routes checked against `src/routes/`: no other change.
- **Notes:**
  - Order of checks: project (404), entry on this project (404), project Open (422), entry has no call (409), entry at Selected (422), budget (422). The call check comes before the stage check, because a booked entry is already at Scheduled, so a second booking gives 409 as Done when asks.
  - `startsAt` must end in `Z`: a timestamp with an offset (`+02:00`) is a 400.
  - Live check passed on the local database: past start, 481 minutes and an offset each gave 400. A Screened entry gave 422. A first booking gave 201 and the entry moved to Scheduled. A second booking gave 409. 10.25 of 10 credits gave 422, and landing exactly on 10 gave 201. A PM got 403. Two QA entries on project `a74b9d3d-…` were set to Selected in SQL for this and now have Scheduled calls.

**Manual test steps**

1. Setup: run `npx prisma migrate dev`. Sign in as `qa-ra@test.local`, `qa-pm@test.local` and `qa-co@test.local` (password `QaTest-Pass-12345`), or use your own seeded accounts. You need an Open project with a known budget (e.g. 10) and entries at Selected (move them as in TASK-022, or set `stage = 'Selected'` in SQL).
2. `POST /projects/<id>/pipeline-entries/<entryId>/call` as RA with `{ "startsAt": "2027-01-05T14:00:00Z", "plannedMinutes": 480 }`: 201 with `status: "Scheduled"`, the amounts null and `bookedBy` set. `GET /projects/<id>` shows the entry at Scheduled with this `call`. Entries with no call show `call: null`.
3. The same request again: 409 "The expert already has a call on this project".
4. On a Sourced, Screened or Proposed entry: 422 "A call can only be booked for a Selected expert. The expert is <stage>".
5. Budget: with 8 credits used and a budget of 10, book another Selected entry with 135 minutes: 422 "This call would take the project over its call budget: 10.25 of 10 credits". With 120 minutes: 201 (exactly on the budget).
6. Closed project: set `status = 'Closed'` on a project that has a Selected entry (in SQL, since there is no edit route): 422 "This project is closed".
7. As PM or CO: 403.
8. Bad input: `startsAt` in the past, or with an offset instead of `Z`, `plannedMinutes` 0, 481 or 1.5, or a missing field: 400. Bad UUIDs: 400. A random project UUID: 404 "Project not found". A real entry through another project's URL: 404 "Pipeline entry not found". No token: 401.
9. Billable time (read `src/lib/billing.ts`, or check through TASK-024): 10 → 30, 30 → 30, 37 → 45, 61 → 75 minutes, and 45 minutes → 0.75 credits.
