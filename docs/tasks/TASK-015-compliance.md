# TASK-015: Record compliance

- **Status:** To do
- **Depends on:** TASK-014
- **Sources:** [PRD 01](../prd/01-login-roles-access.md), [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

`PUT /experts/:id/compliance` lets a CO record an expert's terms date and conflict check result. Every expert read shows whether compliance is complete.

## Why

Only COs record compliance, and recording it is the approval (PRD 01). The pipeline uses the status to allow or block Proposed (PRD 02).

## How

- **Route:** `PUT /experts/:id/compliance` with `requireRole('CO')`. Body: `termsSignedAt` (a date, today or earlier in UTC) and `conflictCheckPassed` (bool).
- **Service:** sets `terms_signed_at`, `conflict_check_passed`, `compliance_recorded_by_id` (the CO) and `compliance_recorded_at`, and sets `expiring_soon` to false in the same write (database.md, Experts).
- **Status:** one service function decides if compliance is complete. It is complete when `conflict_check_passed` is true and today (UTC) is before the anniversary of `terms_signed_at`. It is never stored. TASK-022 reuses it for the Proposed rule.
- Expert reads return `compliance: { termsSignedAt, conflictCheckPassed, status }`, where `status` is `complete` or `not_complete`.
- **Done when:**
  - A CO records terms signed today with the check passed. The status is `complete`.
  - Terms signed on 2026-01-15 show as `complete` on 2027-01-14 and `not_complete` on 2027-01-15. Test this with a fixed clock.
  - A failed check gives `not_complete`, and so does an expert with nothing recorded.
  - A terms date in the future returns 400.
  - An RA or PM gets 403.

## Decisions

- Compliance stops being complete on the anniversary of the terms date (UTC).
- The terms date can't be in the future.

## Open questions

- None
