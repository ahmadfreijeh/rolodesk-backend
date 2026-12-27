# TASK-025: Void a booked call when the expert leaves the project

- **Status:** Done
- **Depends on:** TASK-023
- **Sources:** [PRD 04](../../prd/04-calls-billing.md), [PRD 02](../../prd/02-pipeline.md), [database.md](../../engineering/database.md)

## What

When an RA moves an expert to Rejected or Withdrawn while their call is booked, the call becomes Void in the same transaction.

## Why

PRD 04: calls can't be cancelled in version 1. If the expert is moved to Rejected or Withdrawn while a call is booked, the call becomes Void. A void call has no fee and no credits, and it stops counting against the budget. Without this, a dropped expert's call would keep taking up budget.

## How

- Change `moveStage` in `projects.service.ts` (TASK-022): when the move is to Rejected or Withdrawn and the entry's call is Scheduled, set the call's `status` to Void, inside the existing transaction that locks the entry.
- A Completed call is not touched: it isn't booked any more, and it is final.
- A Void call has no fee or credits, and the budget sum (TASK-023) already leaves it out.
- Add the update to `calls.repository.ts`.
- **Done when:**
  - Rejecting a Scheduled expert with a reason sets their call to Void, and `GET /projects/:id` shows it.
  - After that, a booking that was blocked by the budget now fits.
  - Withdrawing a Completed expert leaves their call Completed.
  - If the move fails, the call stays Scheduled.

## Decisions

- Voiding is its own task, after booking.

## Open questions

- None

## QA

- **Built:**
  - `src/repositories/calls.repository.ts` (`voidCall`)
  - `src/services/projects.service.ts` (`moveStage` voids a Scheduled call on Rejected or Withdrawn)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (143, after the task-tester run)
- **Tests written:** by the task-tester agent, 110 new tests for TASK-023 to TASK-025 together (full suite 143, all pass). Real Postgres behaviour (row locks, unique key, CHECKs, rollback) isn't covered, as T006 has no test database.
  - `tests/repositories/calls.repository.test.ts` (voidCall, Void left out of the sum)
  - `tests/services/projects.calls.service.test.ts` (moving to Rejected or Withdrawn)
  - `tests/api/calls.test.ts` (PATCH .../stage voids the call)
  - `tests/helpers/projects.fixtures.ts` (shared builders)
- **API file:** `PATCH /projects/{id}/pipeline-entries/{entryId}/stage` description now says a Scheduled call becomes Void on Rejected or Withdrawn. No new endpoint. All other routes checked against `src/routes/`: no other change.
- **Notes:**
  - The call is voided before the entry's stage is updated, inside the same transaction that locks the entry, so the response already shows the call as Void. If any step fails, the whole move rolls back and the call stays Scheduled. This wasn't checked live, because no failing move gets past the earlier checks.
  - Live check passed on the local database (project `a74b9d3d-…`, budget 10, 1.25 credits completed): booking 480 minutes for one entry gave 201 (9.25 used). 480 minutes for a second entry gave 422. Rejecting the first entry gave 200 with its call Void. The second booking then gave 201. Withdrawing a Completed expert left their call Completed with its 0.75 credits.
  - QA data added: an expert "QA Void Expert" (`qa-void@test.local`) with an entry on that project. It was set to Selected in SQL and now has a Scheduled 480-minute call.

**Manual test steps**

1. Setup: sign in as `qa-ra@test.local` (password `QaTest-Pass-12345`). You need an Open project with a known budget, one entry with a Scheduled call (book it as in TASK-023), one Selected entry with no call, and one entry with a Completed call (as in TASK-024).
2. `PATCH /projects/<id>/pipeline-entries/<entryId>/stage` with `{ "stage": "Rejected", "reason": "Client changed scope" }` on the entry with the Scheduled call: 200, the entry is Rejected and `call.status` is `"Void"`. `GET /projects/<id>` shows the same. The call has no fee and no credits.
3. Budget: before step 2, book a call for the Selected entry that only fits without the first call: 422. After step 2, the same booking gives 201.
4. `{ "stage": "Withdrawn", "reason": "..." }` on the entry with the Completed call: 200, the entry is Withdrawn and its call stays Completed with its fee and credits.
5. Withdrawing an entry with a Scheduled call also makes it Void (same as step 2).
6. A failed move leaves the call alone: on a closed project (set `status = 'Closed'` in SQL), rejecting an entry with a Scheduled call gives 422 "This project is closed", and the call is still Scheduled.
