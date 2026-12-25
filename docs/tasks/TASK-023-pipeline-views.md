# TASK-023: View a project's pipeline and an entry's audit trail

- **Status:** To do
- **Depends on:** TASK-021
- **Sources:** [PRD 02](../prd/02-pipeline.md), [PRD 01](../prd/01-login-roles-access.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

`GET /projects/:id/pipeline-entries` returns a paged list of the experts on a project with their stages. `GET /pipeline-entries/:id/audit` returns every stage change of one entry, in order.

## Why

PRD 02: the pipeline shows where every expert stands, and every stage change is recorded with who, when, from, to and the reason. RAs, PMs and COs can view both. Admins can't.

## How

- **Pipeline:** `GET /projects/:id/pipeline-entries` with `requireRole('RA', 'PM', 'CO')`, paged as in architecture.md (Lists), with an optional `?stage` filter.
  - Each item: the entry ID, the expert (ID, name, compliance status), the stage, the reason, and when it was last moved.
  - An unknown project throws `NotFound` (404).
- **Audit trail:** `GET /pipeline-entries/:id/audit` with `requireRole('RA', 'PM', 'CO')`.
  - Reads the entry's `pipeline.stage` log rows with `logs.repository.listFor` (TASK-018), oldest first.
  - Each item: who (user ID and name, including deleted users), when, from (`before.stage`, null for the first row), to (`after.stage`), and the reason.
  - Not paged: one entry has few rows.
  - There is no route to edit or delete the trail.
- **Done when:**
  - The pipeline list shows every entry on the project with its stage, and `?stage=Proposed` narrows it.
  - After Sourced → Screened → Rejected, the trail has three rows in order with the right from, to and reason.
  - The name still shows after the user who made a move is deleted.
  - An Admin gets 403 on both routes.

## Decisions

- Admins can't view the pipeline or the audit trail.
- Offset paging for the pipeline list.

## Open questions

- None
