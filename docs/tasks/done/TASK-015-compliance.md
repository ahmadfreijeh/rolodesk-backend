# TASK-015: Record compliance

- **Status:** Done
- **Depends on:** TASK-014
- **Sources:** [PRD 01](../../prd/01-login-roles-access.md), [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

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

## QA

- **Built:**
  - `src/types/experts.types.ts` (compliance types and `COMPLIANCE_STATUSES`)
  - `src/schemas/experts.schema.ts` (`recordComplianceBody`)
  - `src/repositories/experts.repository.ts` (`setExpertCompliance`)
  - `src/services/experts.service.ts` (`complianceStatus`, `complianceView`, `recordCompliance`; every expert read includes `compliance`)
  - `src/controllers/experts.controller.ts` (`putCompliance`)
  - `src/routes/experts.route.ts` (`PUT /experts/:id/compliance`)
- **Checks:** lint pass, typecheck pass, tests pass (28, none new)
- **Tests written:** None. The fixed-clock case was checked by calling `complianceStatus` with a set date; it still needs a real test.
- **API file:** added `PUT /experts/{id}/compliance` and the `Compliance` schema

**Choices made while building**

- `PUT /experts/:id/compliance` returns 200 with the full expert, so the new status shows straight away.
- `complianceStatus(fields, now)` takes the clock as an argument, so tests can pass a fixed date.

**Manual test steps**

1. Setup: an expert from TASK-014. Sign in as `co@`, `ra@` and `pm@rolodesk.local`.
2. As CO, `PUT /experts/:id/compliance` with today's UTC date and `conflictCheckPassed: true`. Expected: 200, `compliance.status: "complete"`. In psql, `compliance_recorded_by_id` is the CO, `compliance_recorded_at` is set and `expiring_soon` is false (set it to true first to see it cleared).
3. The same with `conflictCheckPassed: false`. Expected: `status: "not_complete"`.
4. An expert with nothing recorded shows `termsSignedAt: null`, `conflictCheckPassed: null`, `status: "not_complete"`.
5. `termsSignedAt: "2099-01-01"`. Expected: 400 "Can't be in the future".
6. As RA and as PM, the same PUT. Expected: 403.
7. Anniversary: in psql set `terms_signed_at = '2026-01-15'`, `conflict_check_passed = true`. With a fixed clock, `complianceStatus` gives `complete` on 2027-01-14 and `not_complete` on 2027-01-15.
