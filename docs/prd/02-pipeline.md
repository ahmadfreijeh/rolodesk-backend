# PRD 02: Pipeline

## Goal

Each project has a pipeline that shows where every expert stands, from being found to the call being done. The rules stop an expert from being proposed when they shouldn't be.

## Who uses it

- Research Associates (RAs) are the only ones who move experts through the pipeline.
- PMs and COs can see the pipeline but can't move experts. Admins don't see it. (See PRD 01.)

## Stages

| Stage | Meaning |
|---|---|
| Sourced | Expert added to the project |
| Screened | RA has screened the expert |
| Proposed | Expert has been offered to the client |
| Selected | Client picked the expert |
| Scheduled | A call is booked |
| Completed | The call is done |
| Rejected | Out of this project (end) |
| Withdrawn | Out of this project (end) |

## How experts move

- An expert can be added to a project only once.
- Experts move forward one stage at a time. No skipping stages and no going back.
- From any stage, an RA can move an expert to Rejected or Withdrawn. A short reason is required.
- Rejected and Withdrawn are final. The expert can't be moved out of them.
- RAs move experts by hand up to Selected.
- Scheduled and Completed are set by calls:
  - When an RA schedules a call, the expert moves from Selected to Scheduled.
  - When an RA marks the call complete, the expert moves from Scheduled to Completed.

## Rules

1. **Restricted companies.** Each project lists restricted companies. An expert who currently works at one of them:
   - can't be added to the project (Sourced), and
   - can't be proposed. The check runs again at that point in case their job changed.
2. **Compliance.** An expert can be moved to Proposed only if their compliance is complete:
   - terms signed within the last 12 months, and
   - conflict check passed.
3. When a move breaks a rule, the server blocks it and the RA sees a plain message saying why.

## Audit trail

Every status change of an expert on a project is recorded with:

- who made it
- when
- the stage it came from
- the stage it went to
- the reason (for Rejected and Withdrawn)

Changes made through calls are recorded the same way, under the RA who did the call action.

RAs, PMs and COs can view the audit trail. Whether Admins can see it is still open (PRD 01, question 4). Nobody can edit or delete it.

## Not in version 1

- Going back a stage, or reopening Rejected and Withdrawn.
- PMs moving experts.
- Notifications on status changes.

## Settled in PRD 04

- An expert has one call per project in version 1.
- Calls can't be cancelled. If an expert is moved to Rejected or Withdrawn while a call is booked, that call becomes Void.
