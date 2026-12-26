# TASK-022: Move an expert through the pipeline

- **Status:** To do
- **Depends on:** TASK-015, TASK-021
- **Sources:** [PRD 02](../prd/02-pipeline.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

`PATCH /projects/:id/pipeline-entries/:entryId/stage` lets an RA move an expert forward one stage up to Selected, with the Proposed rules checked, or move them to Rejected or Withdrawn with a reason.

## Why

PRD 02: experts move forward one stage at a time, and RAs move them by hand up to Selected. An expert can be proposed only if their compliance is complete and they don't work at a restricted company. From any stage, an RA can reject or withdraw an expert with a reason, and those stages are final.

## How

- **Where the code goes:** the projects files (route, controller, service, schema), like TASK-021. No separate pipeline service or route.
- **Route:** `PATCH /projects/:id/pipeline-entries/:entryId/stage` with `requireRole('RA')`. Body: `stage`, and `reason`. Zod requires a non-empty reason for Rejected and Withdrawn and allows none for other stages.
- An entry that belongs to another project throws `NotFound` (404).
- **Service rules,** in one transaction that locks the entry row:
  - The project is Open (`assertProjectOpen`, TASK-019).
  - Nothing moves out of Rejected or Withdrawn (`RuleBroken`, 422).
  - **Forward by hand:** only Sourced → Screened → Proposed → Selected. Skipping a stage, going back, or moving to Scheduled or Completed throws `RuleBroken` (422) with a plain reason. Calls set Scheduled and Completed (PRD 04).
  - **Into Proposed:** compliance is complete (TASK-015), and the restricted company check passes again (TASK-021). Each failure throws `RuleBroken` with its own message.
  - **Rejected or Withdrawn:** allowed from any other stage.
  - It updates `stage`, `reason` (for Rejected and Withdrawn) and `updated_by_id`, and writes a log row: `action = 'pipeline.stage'`, `before = { stage }` and `after = { stage, reason }`.
- Voiding a booked call comes with calls (PRD 04), not here.
- **Done when:**
  - Sourced → Screened → Proposed → Selected works for a compliant expert, with one log row per move, and the history in `GET /projects/:id` shows each move in order.
  - Sourced → Proposed, Screened → Sourced and Selected → Scheduled each return 422.
  - Proposing an expert whose compliance isn't complete returns 422 with a compliance message.
  - Proposing an expert who started a job at a restricted company after being sourced returns 422.
  - Rejecting from Screened with a reason works, and the reason is on the entry and in the history. Rejecting with no reason returns 400.
  - Any move out of Rejected or Withdrawn returns 422.
  - Moving an entry through another project's URL returns 404.
  - A PM or CO gets 403.

## Decisions

- The stage route lives under `/projects/:id` and in the projects service.

## Open questions

- None
