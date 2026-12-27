# TASK-026: Show credits used and over budget on projects

- **Status:** Done
- **Depends on:** TASK-024
- **Sources:** [PRD 04](../../prd/04-calls-billing.md), [database.md](../../engineering/database.md)

## What

`GET /projects` and `GET /projects/:id` return `creditsUsed` and `overBudget` for each project.

## Why

PRD 04: a completed call that runs long can take the project over budget, and the client is still charged for the real time. The project must then be shown as over budget.

## How

- `creditsUsed` = credits of Completed calls + planned credits of Scheduled calls. Void calls are left out. Reuse the sum from TASK-023.
- `overBudget` = `creditsUsed` > `call_budget_credits`.
- Add both to `ProjectView`, so the list and the details return them. Returned as numbers.
- On the list, load the sums for the whole page in one query, not one per project.
- Update `docs/api/openapi.json`.
- **Done when:**
  - A project with a budget of 1, one call completed at 37 minutes (0.75) and one booked at 30 minutes (0.5) shows `creditsUsed: 1.25` and `overBudget: true`.
  - A project with no calls shows `creditsUsed: 0` and `overBudget: false`.
  - A Void call doesn't count.
  - The list shows the same values as the details.

## Decisions

- Both fields are on the details and the list.

## Open questions

- None

## QA

- **Built:**
  - `src/repositories/calls.repository.ts` (`sumCreditsByProject`, one query for many projects; `sumProjectCredits` now uses it)
  - `src/types/projects.types.ts` (`creditsUsed` and `overBudget` on `ProjectView`)
  - `src/services/projects.service.ts` (`toProjectView(project, creditsUsed)`, the list sums its page in one call, the details use `sumProjectCredits`)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (160)
- **Tests written:** by the task-tester agent
  - `tests/repositories/calls.repository.test.ts` (the two `sumProjectCredits` tests rewritten for the single query, plus `sumCreditsByProject`)
  - `tests/services/projects.budget.service.test.ts`
  - `tests/api/projects.budget.test.ts`
- **API file:** the `Project` schema (and so `ProjectDetails`) gains `creditsUsed` and `overBudget`, and the examples show them. `GET /projects` and `GET /projects/{id}` descriptions mention them. All other routes checked against `src/routes/`: no other change.
- **Notes:**
  - `sumProjectCredits` changed from two queries to one, so its two TASK-023 tests were rewritten. The rule is the same.
  - Closed projects show the fields too. The task doesn't treat them differently.
  - Live check passed on the local database: project `a74b9d3d-…` (budget 10, two Completed calls of 0.75 and 0.5, one Scheduled 480-minute call, one Void call) showed `creditsUsed: 9.25` and `overBudget: false` in both the list and the details. Projects with no calls showed 0 and false. With the budget lowered to 9 in SQL, both showed `overBudget: true`. The budget was set back to 10.

**Manual test steps**

1. Setup: sign in as `qa-ra@test.local`, `qa-pm@test.local` or `qa-co@test.local` (password `QaTest-Pass-12345`). You need an Open project with a budget of 1. Book a call and complete it at 37 minutes (0.75 credits, TASK-024). Book another at 30 minutes and leave it Scheduled (0.5).
2. `GET /projects/<id>`: `creditsUsed: 1.25`, `overBudget: true`.
3. A project with no calls: `creditsUsed: 0`, `overBudget: false`.
4. Void a Scheduled call (reject the expert, TASK-025): its planned credits drop out of `creditsUsed`.
5. `GET /projects`: each project shows the same `creditsUsed` and `overBudget` as its details.
6. A project exactly on its budget (e.g. budget 1.25 with the calls from step 1) has `overBudget: false`.
