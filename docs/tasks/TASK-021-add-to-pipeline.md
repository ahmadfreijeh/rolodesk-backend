# TASK-021: Add an expert to a project

- **Status:** To do
- **Depends on:** TASK-014, TASK-018, TASK-020
- **Sources:** [PRD 02](../prd/02-pipeline.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

The `pipeline_entries` table, and `POST /projects/:id/pipeline-entries`, which adds an expert to a project at Sourced.

## Why

Each project's pipeline tracks where every expert stands (PRD 02). An expert who currently works at a restricted company must not be added.

## How

- **Table** `pipeline_entries`: `id` uuid, `project_id` FK, `expert_id` FK, `stage` (enum Sourced, Screened, Proposed, Selected, Scheduled, Completed, Rejected, Withdrawn), `reason` text null, `created_by_id` and `updated_by_id` FK → `users`, timestamps. A unique key on `(project_id, expert_id)`. No `deleted_at`.
- **Route:** `POST /projects/:id/pipeline-entries` with `requireRole('RA')`. Body: `expertId`.
- **Service rules,** in one transaction:
  - The project is Open (`assertProjectOpen`, TASK-020).
  - The expert isn't on the project already. If they are, it throws `Conflict` (409). The unique key backs this up.
  - Restricted company check: if any current role (no `end_date`, not deleted) is at one of the project's restricted companies, it throws `RuleBroken` (422), naming the company. This check is one service function, which TASK-022 reuses.
  - It creates the entry at Sourced and writes a log row: `action = 'pipeline.stage'`, `entity = 'pipeline_entries'`, `before = null`, `after = { stage: 'Sourced' }`.
- **Done when:**
  - An RA adds an expert (201) and one log row is written.
  - Adding the same expert again returns 409.
  - An expert who currently works at a restricted company gets 422. One who left that company (end date set) can be added.
  - Adding to a closed project returns 422. A PM gets 403.

## Decisions

- None

## Open questions

- None
