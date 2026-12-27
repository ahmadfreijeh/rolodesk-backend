# TASK-024: Complete a call

- **Status:** Done
- **Depends on:** TASK-023
- **Sources:** [PRD 04](../../prd/04-calls-billing.md), [PRD 02](../../prd/02-pipeline.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

## What

`PATCH /projects/:id/pipeline-entries/:entryId/call/complete` lets an RA enter a booked call's real length. It saves the billable time, the expert fee and the client credits, and moves the expert to Completed.

## Why

PRD 04: the RA enters the actual length to complete a call. The fee is the expert's hourly rate × billable hours, rounded to the currency's decimals, and the client pays 1 credit per billable hour. The rate at the moment of completing is saved, so a later rate change doesn't change past fees. A completed call is final. Completing moves the expert to Completed (PRD 02).

## How

- **Where the code goes:** the projects files and `calls.repository.ts`, like TASK-023.
- **Route:** `PATCH /projects/:id/pipeline-entries/:entryId/call/complete` with `requireRole(ROLES.RA)`, `validateParams(pipelineEntryParams)`, `validateBody(completeCallBody)`. Body: `actualMinutes` (whole number, 1 to 480). Bad input returns 400.
- **Service rules,** in one transaction that locks the entry row:
  - The project exists and the entry is on it (`NotFound`, 404), and the project is Open (`assertProjectOpen`, 422).
  - The entry has a call, or it throws `NotFound` (404).
  - The call is Scheduled, or it throws `RuleBroken` (422): a Completed call is final, and a Void call can't be completed.
  - **Amounts:** billable minutes and credits from `src/lib/billing.ts` (TASK-023). Fee = the expert's current `hourly_rate` × billable minutes / 60, rounded to the currency's decimals (`src/lib/currency.ts`). The rate and currency are read through `experts.service`, not its repository.
  - It saves `actual_minutes`, `billable_minutes`, `rate_snapshot`, `currency_snapshot`, `fee_amount`, `credits`, `completed_by_id`, `completed_at` and `status = Completed`, and moves the entry to Completed with `updated_by_id`.
- Returns 200 with the call (same shape as in TASK-023).
- Update `docs/api/openapi.json`.
- **Done when:**
  - 37 minutes at 300 EUR per hour gives 45 billable minutes, 0.75 credits and a fee of 225.00 EUR. The entry is at Completed.
  - 10 minutes gives 30 billable minutes. JPY fees have no decimals and KWD fees have 3.
  - Changing the expert's rate afterwards doesn't change the call's fee.
  - Completing the call again returns 422. An entry with no call returns 404.
  - Completing on a closed project returns 422. A PM or CO gets 403.
  - 0 or 481 minutes returns 400.

## Decisions

- A closed project blocks completing too. The owning PM reopens it first (PRD 04, open question 3).
- Actual length is 1 to 480 minutes. Completing is allowed at any time, with no check against the start time.
- Expert paid and client charged markers aren't built in this phase. The call shows its fee and credits only.
- No log row for the move to Completed, because TASK-018 (logs table) is skipped.
- If the expert was deleted after the call was booked, completing returns 404 "Expert not found" for now. Later, deleting an expert should be blocked while they have a booked call.
- The fee is rounded half up, with exact decimal math (333.33 EUR × 0.75 h = 249.9975 → 250.00).

## Open questions

- None

## QA

- **Built:**
  - `src/lib/billing.ts` (`feeFor`, decimal math, rounded half up)
  - `src/types/experts.types.ts` (`ExpertRate`)
  - `src/repositories/experts.repository.ts` (`findActiveExpertRate`)
  - `src/services/experts.service.ts` (`getExpertRate`, 404 for a deleted expert)
  - `src/types/projects.types.ts` (`CallCompletionData`, `CompleteCallInput`)
  - `src/repositories/calls.repository.ts` (`updateCallCompletion`)
  - `src/services/projects.service.ts` (`completeCall`)
  - `src/schemas/projects.schema.ts` (`completeCallBody`)
  - `src/controllers/projects.controller.ts` (`patchCallComplete`)
  - `src/routes/projects.route.ts` (`PATCH /projects/:id/pipeline-entries/:entryId/call/complete`)
  - `docs/api/openapi.json`
- **Checks:** lint pass (Prettier fixed once on `billing.ts`), typecheck pass, tests pass (143, after the task-tester run)
- **Tests written:** by the task-tester agent, 110 new tests for TASK-023 to TASK-025 together (full suite 143, all pass). Real Postgres behaviour (row locks, unique key, CHECKs, rollback) isn't covered, as T006 has no test database.
  - `tests/lib/billing.test.ts` (fees, half up, JPY and KWD)
  - `tests/schemas/projects.schema.test.ts` (completeCallBody)
  - `tests/services/projects.calls.service.test.ts` (completing)
  - `tests/api/calls.test.ts` (PATCH .../call/complete)
  - `tests/helpers/projects.fixtures.ts` (shared builders)
- **API file:** added `PATCH /projects/{id}/pipeline-entries/{entryId}/call/complete`. All other routes checked against `src/routes/`: no other change.
- **Notes:**
  - Order of checks: project (404), entry on this project (404), project Open (422), call exists (404), call not already Completed (422), call is Scheduled (422), expert not deleted (404).
  - No migration: TASK-023 already made every column.
  - Live check passed on the local database: 0 minutes gave 400. An entry with no call gave 404. 37 minutes at 100 USD gave 45 billable minutes, 0.75 credits and a fee of 75, and the entry moved to Completed. Completing again gave 422. 10 minutes gave 30 billable minutes and 0.5 credits. Changing the expert's rate to 200 left the fee at 75. `feeFor` gave 225 (300 EUR), 250 (333.33 EUR), 15001 (20001 JPY) and 12.345 (16.46 KWD) for 45 minutes. The two QA calls on project `a74b9d3d-…` are now Completed.

**Manual test steps**

1. Setup: sign in as `qa-ra@test.local`, `qa-pm@test.local` and `qa-co@test.local` (password `QaTest-Pass-12345`). You need an Open project with entries that have Scheduled calls (book them as in TASK-023). Use experts paid in EUR (rate 300), JPY and KWD.
2. `PATCH /projects/<id>/pipeline-entries/<entryId>/call/complete` as RA with `{ "actualMinutes": 37 }` for the 300 EUR expert: 200 with `status: "Completed"`, `billableMinutes: 45`, `credits: 0.75`, `fee: { amount: 225, currency: "EUR" }`, and `completedBy` and `completedAt` set. `GET /projects/<id>` shows the entry at Completed.
3. Complete another call with 10 minutes: `billableMinutes: 30`, `credits: 0.5`.
4. A JPY expert's fee has no decimals, and a KWD expert's fee has 3 (e.g. 16.46 KWD per hour and 45 minutes give 12.345).
5. Change the first expert's rate (`PATCH /experts/<id>` with `hourlyRate` and `currency`). The completed call's fee stays the same in `GET /projects/<id>`.
6. Complete the same call again: 422 "The call is already completed, which is final".
7. An entry with no call: 404 "Call not found".
8. Closed project: set `status = 'Closed'` in SQL on a project with a Scheduled call: 422 "This project is closed".
9. Deleted expert: soft delete an expert who has a Scheduled call (set `deleted_at = now()` in SQL), then complete it: 404 "Expert not found".
10. As PM or CO: 403.
11. Bad input: `actualMinutes` 0, 481, 1.5 or missing: 400. Bad UUIDs: 400. A random project UUID: 404 "Project not found". A real entry through another project's URL: 404 "Pipeline entry not found". No token: 401.
