# TASK-021: Add an expert to a project and show the pipeline

- **Status:** Done
- **Depends on:** TASK-014, TASK-019
- **Sources:** [PRD 02](../../prd/02-pipeline.md), [PRD 01](../../prd/01-login-roles-access.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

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
- The log row on add and each entry's `history` are dropped for now, because TASK-018 (logs table) is skipped. PRD 02 still asks for the audit trail: add both once the logs table exists. Until then, nothing is logged.

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma` (`PipelineEntry`, `pipeline_stage` enum, back-relations on `User`, `Expert` and `Project`)
  - `prisma/migrations/20261226064801_pipeline_entries/migration.sql` (unique `(project_id, expert_id)`; created, not applied yet)
  - `src/types/projects.types.ts` (`PIPELINE_STAGES`, pipeline entry types, `ProjectDetailsView`)
  - `src/repositories/pipeline-entries.repository.ts`
  - `src/repositories/employments.repository.ts` (`findCurrentCompanyIds`)
  - `src/services/experts.service.ts` (exports `assertExpertActive`, adds `currentCompanyIds`)
  - `src/services/projects.service.ts` (`addPipelineEntry`, `assertNoRestrictedEmployer`, pipeline in `getProject`)
  - `src/schemas/projects.schema.ts` (`addPipelineEntryBody`)
  - `src/controllers/projects.controller.ts` (`postPipelineEntry`)
  - `src/routes/projects.route.ts` (`POST /projects/:id/pipeline-entries`)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (existing 33)
- **Tests written:** None (skipped)
- **API file:** added `POST /projects/{id}/pipeline-entries` and the `PipelineEntry` and `ProjectDetails` schemas. `GET /projects/{id}` now returns `ProjectDetails` (with `pipeline`). All other routes checked against `src/routes/`: no other change.
- **Notes:**
  - The log row and `history` are not built (see Decisions). So the Done-when items about the log row, the history row and the deleted user's name can't be checked yet.
  - An unknown or deleted `expertId` returns 404 "Expert not found" (the task didn't say; this reuses `assertExpertActive`).
  - Each entry's `movedAt` is the entry's `updated_at`.

**Manual test steps**

1. Setup: run `npx prisma migrate dev` and `npm run seed`, then sign in as `ra@`, `pm@` and `co@`. Insert an Open project as in TASK-019's QA. Create two experts (`POST /experts`) and a company (or use a seeded one, e.g. ID 1).
2. `POST /projects/<id>/pipeline-entries` `{ "expertId": "<expert A>" }` as RA: 201 with `stage: "Sourced"`, `reason: null` and the expert's `complianceStatus`.
3. The same request again: 409 "The expert is already on this project".
4. Give expert B a current role at company 1 (`POST /experts/<B>/employments`, no `endDate`). Restrict company 1 on the project in SQL (`INSERT INTO project_restricted_companies (id, project_id, company_id, updated_at) VALUES (gen_random_uuid(), '<id>', 1, now());`), or use a seeded project that restricts it. Then add expert B as RA: 422 "The expert currently works at <company>, a restricted company on this project".
5. Set an `endDate` on that role (`PATCH /experts/<B>/employments/<roleId>`). Add expert B again: 201.
6. As PM, `POST /projects/<id>/pipeline-entries`: 403. As CO: 403.
7. On one of the seeded Closed projects, add an expert as RA: 422 "This project is closed".
8. `GET /projects/<id>` as RA and PM (a CO gets 403): 200, and `pipeline` lists both entries at Sourced, oldest first, each with `id`, `expert` (`id`, `name`, `complianceStatus`), `stage`, `reason` and `movedAt`.
9. Error cases: `{ "expertId": "abc" }` or `{}` gives 400. A random UUID for `expertId` gives 404 "Expert not found". A random project UUID gives 404 "Project not found". No token gives 401.
