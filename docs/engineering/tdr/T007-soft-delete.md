# T007: Soft delete, no hard deletes

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Calls (including their budget overrides), fees and logs (including the pipeline audit trail) all point to users, experts, clients and projects (PRDs 02 to 04). If any of those were really removed, past fees and the audit trail would lose who and what they were about. Staff also leave the company, and their accounts must stop working without wiping their history (PRD 01).

## Decision

- **Nothing is hard deleted.** Deleting a record sets its `deleted_at`. The row stays.
- **Reads leave out deleted rows by default.** Repositories add `deleted_at IS NULL` unless a read asks for deleted rows, for example to show who made an old log entry.
- **Deleting a user** sets `deleted_at`. The auth step rejects deleted users, so they are locked out on their next request (T009).
- **Cascade only to what belongs to the parent.** The service soft deletes the children in the same transaction, for example a client account's contacts or an expert's employment history.
- **Never cascade to money or history.** Pipeline entries, calls, fees and logs can't be deleted at all.
- **The database backs this up.** The app's database user has no `DELETE` grant on any table, and foreign keys use `ON DELETE RESTRICT`.

Details are in [database.md](../database.md).

## Why

- **History stays whole.** Every call, fee and log row keeps pointing at a real row, even after the person or record is gone from the app.
- **Leavers are simple.** Deleting a user locks them out right away, but what they did stays on record.
- **Mistakes can be undone.** A record deleted by mistake can be brought back by clearing `deleted_at`.

## Alternatives considered

- **Hard delete with cascades.** Rejected because it would remove calls, fees and log rows along with their parent.
- **Hard delete blocked by foreign keys.** Keeps history, but then most records could never be deleted, including leavers.
- **An `is_active` flag only on users.** Solves leavers but not other records. A single rule for every table is easier to follow.

## Trade-offs

- Every read must filter out deleted rows. Forgetting the filter shows deleted data. A shared Prisma extension in the repository layer keeps this in one place.
- Unique rules, such as user email, need partial indexes (`WHERE deleted_at IS NULL`), which Prisma's schema can't express, so they go in hand-written migrations.
- Deleted rows stay in the tables and keep growing them.

## Changed

- 2026-12-25: Dropped the `sessions` exception, since login moved to a JWT with no sessions table (T009). There is now no `DELETE` grant on any table.
- 2026-12-26: Budget overrides are now saved on the call, not as log rows — the override moved onto the call (Pending override flow).
