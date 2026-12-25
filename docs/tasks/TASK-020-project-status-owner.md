# TASK-020: Close, reopen and hand over a project

- **Status:** To do
- **Depends on:** TASK-019
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md)

## What

`PUT /projects/:id/status` lets the owning PM close or reopen a project, and a closed project becomes read-only. `PUT /projects/:id/owner` lets the owning PM hand the project to another PM.

## Why

PRD 03: a closed project is read-only, with no pipeline moves and no new calls, and the owning PM can reopen it. The owning PM can also hand the project to another PM.

## How

- **Status:** `PUT /projects/:id/status` with `requireRole('PM')`. Body: `status` (`Open` or `Closed`). Only the owner may do it (`Forbidden`, 403).
- **Read-only:** a service helper, `assertProjectOpen(project)`, throws `RuleBroken` (422) with "This project is closed". `PATCH /projects/:id` calls it, which also covers budget changes. The pipeline tasks reuse it.
- **Handover:** `PUT /projects/:id/owner` with `requireRole('PM')`. Body: `ownerId`.
  - Only the current owner may do it (`Forbidden`, 403).
  - The new owner must be an active (not deleted) user with the PM role. Otherwise it throws `RuleBroken` (422).
  - It changes `owner_id`. Handovers aren't logged for now (database.md).
- **Done when:**
  - The owner closes a project, and `PATCH /projects/:id` then returns 422, including for a budget change. After reopening, editing works again.
  - After a handover, the new PM can edit the project and the old PM gets 403.
  - Handing a project to an RA or a deleted user returns 422.
  - A PM who isn't the owner gets 403 on both routes.

## Decisions

- None

## Open questions

- None
