# TASK-021: Add an expert to a project and show the pipeline

- **Status:** To do
- **Depends on:** TASK-014, TASK-018, TASK-019
- **Sources:** [PRD 02](../prd/02-pipeline.md), [PRD 01](../prd/01-login-roles-access.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

The `pipeline_entries` table, `POST /projects/:id/pipeline-entries` to add an expert to a project at Sourced, and the pipeline with each entry's audit trail returned inside `GET /projects/:id`.

## Why

Each project's pipeline tracks where every expert stands, and every stage change is recorded with who, when, from, to and the reason (PRD 02). An expert who currently works at a restricted company must not be added. For now the pipeline comes with the project details, not from its own route.

## How

- **Table** `pipeline_entries`: `id` uuid, `project_id` FK, `expert_id` FK, `stage` (enum Sourced, Screened, Proposed, Selected, Scheduled, Completed, Rejected, Withdrawn), `reason` text null, `created_by_id` and `updated_by_id` FK → `users`, timestamps. A unique key on `(project_id, expert_id)`. No `deleted_at`.
- **Where the code goes:** the projects files (`projects.route.ts`, `projects.controller.ts`, `projects.service.ts`, `projects.schema.ts`). No separate pipeline service or route. Only the table gets its own repository, `pipeline-entries.repository.ts`.
- **Add route:** `POST /projects/:id/pipeline-entries` with `requireRole('RA')`. Body: `expertId`.
- **Add rules,** in one transaction:
  - The project is Open (`assertProjectOpen`, TASK-019).
  - The expert isn't on the project already. If they are, it throws `Conflict` (409). The unique key backs this up.
  - Restricted company check: if any current role (no `end_date`, not deleted) is at one of the project's restricted companies, it throws `RuleBroken` (422), naming the company. This check is one service function, which TASK-022 reuses.
  - It creates the entry at Sourced and writes a log row: `action = 'pipeline.stage'`, `entity = 'pipeline_entries'`, `before = null`, `after = { stage: 'Sourced' }`.
- **Pipeline in the details:** `GET /projects/:id` gains `pipeline`, a list of every entry on the project:
  - Each entry: its ID, the expert (ID, name, compliance status), the stage, the reason, when it was last moved, and `history`.
  - `history`: the entry's `pipeline.stage` log rows (TASK-018), oldest first. Each row: who (user ID and name, including deleted users), when, from (`before.stage`, null for the first row), to (`after.stage`), and the reason.
  - Load the history for all entries in one query, not one per entry.
  - There is no route to edit or delete the history.
- **Done when:**
  - An RA adds an expert (201) and one log row is written.
  - Adding the same expert again returns 409.
  - An expert who currently works at a restricted company gets 422. One who left that company (end date set) can be added.
  - Adding to a closed project returns 422. A PM gets 403.
  - `GET /projects/:id` shows the new entry at Sourced with one history row.
  - The name in the history still shows after the user who made a move is deleted.

## Decisions

- The pipeline and its history come with the project details for now. A paged pipeline route can come later if projects get large.
- Admins can't view the project, so they can't see the pipeline or its history.

## Open questions

- None
