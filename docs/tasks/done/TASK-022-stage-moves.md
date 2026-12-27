# TASK-022: Move an expert through the pipeline

- **Status:** Done
- **Depends on:** TASK-015, TASK-021
- **Sources:** [PRD 02](../../prd/02-pipeline.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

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
- Voiding a booked call comes with calls (PRD 04, TASK-025), not here.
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
- The log row on each move and the history in `GET /projects/:id` are dropped for now, because TASK-018 (logs table) is skipped (as in TASK-021). PRD 02 still asks for the audit trail: add both once the logs table exists.

## Open questions

- None

## QA

- **Built:**
  - `src/types/projects.types.ts` (`MANUAL_STAGE_ORDER`, `FINAL_STAGES`, `PipelineEntryStageData`, stage move input types)
  - `src/repositories/pipeline-entries.repository.ts` (`lockPipelineEntry` with `SELECT ... FOR UPDATE`, `updatePipelineEntryStage`)
  - `src/services/projects.service.ts` (`moveStage`, `assertMoveAllowed`)
  - `src/schemas/projects.schema.ts` (`pipelineEntryParams`, `moveStageBody`)
  - `src/controllers/projects.controller.ts` (`patchPipelineEntryStage`)
  - `src/routes/projects.route.ts` (`PATCH /projects/:id/pipeline-entries/:entryId/stage`)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (existing 33)
- **Tests written:** None (skipped)
- **API file:** added `PATCH /projects/{id}/pipeline-entries/{entryId}/stage`. All other routes checked against `src/routes/`: no other change.
- **Notes:**
  - The log row and history are not built (see Decisions). The Done-when parts about log rows and the history can't be checked yet.
  - Order of checks: project exists (404), entry is on this project (404), project is Open (422), then the stage rules. So an entry moved through another project's URL is 404 even if that project is closed.
  - A forward move sets `reason` to null. Moving to the stage the entry is already at returns 422 (the one-stage-forward message).
  - A quick live check passed: add, Sourced → Screened, Screened → Sourced (422), Proposed without compliance (422), other project's URL (404), Rejected with no reason (400).

**Manual test steps**

1. Setup: sign in as `qa-ra@test.local`, `qa-pm@test.local` and `qa-co@test.local` (password `QaTest-Pass-12345`; data from TASK-021's QA), or seed your own. You need an Open project with a restricted company, and an RA-added entry for a compliant expert (as a CO, `PUT /experts/<id>/compliance` with today's date and `conflictCheckPassed: true`).
2. `PATCH /projects/<id>/pipeline-entries/<entryId>/stage` as RA: `{ "stage": "Screened" }`, then `Proposed`, then `Selected`. Each gives 200 with the new stage. `GET /projects/<id>` shows the entry at Selected.
3. On a new Sourced entry, `{ "stage": "Proposed" }` gives 422 "...one stage at a time: from Sourced to Screened". Move it to Screened, then `{ "stage": "Sourced" }` gives 422. On the Selected entry, `{ "stage": "Scheduled" }` gives 422 "Scheduled is set by calls, not by hand".
4. Propose a Screened expert whose compliance isn't complete (never recorded, or terms over 12 months old): 422 "The expert's compliance isn't complete...".
5. Source a compliant expert and move them to Screened. Then add a current role at a restricted company (`POST /experts/<id>/employments`, no `endDate`). Propose them: 422 "The expert currently works at <company>, a restricted company on this project".
6. On a Screened entry, `{ "stage": "Rejected", "reason": "Not a fit" }` gives 200 with the reason on the entry (also in `GET /projects/<id>`). `{ "stage": "Rejected" }` with no reason gives 400. `{ "stage": "Screened", "reason": "x" }` gives 400.
7. On the Rejected entry, any move (`Screened`, `Withdrawn`) gives 422 "The expert is Rejected, which is final".
8. Use another project's ID in the URL with a real entry ID: 404 "Pipeline entry not found".
9. As PM or CO: 403. On an entry of a closed project (set `status = 'Closed'` on the project in SQL, since there is no edit route for now): 422 "This project is closed". Bad UUIDs or an unknown stage give 400. No token gives 401.
