# TASK-026: Show credits used and over budget on projects

- **Status:** To do
- **Depends on:** TASK-024
- **Sources:** [PRD 04](../prd/04-calls-billing.md), [database.md](../engineering/database.md)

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
