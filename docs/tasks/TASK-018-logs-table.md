# TASK-018: Logs table and audit row helper

- **Status:** To do
- **Depends on:** TASK-002
- **Sources:** [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md), [T005](../engineering/tdr/T005-logging-pino.md)

## What

The append-only `logs` table, and a repository method that services call inside their transaction to write an audit row.

## Why

Budget changes (PRD 03) and every pipeline move (PRD 02) need an audit record, written in the same transaction as the change (database.md, Logs).

## How

- **Table** `logs`: `id` uuid, `user_id` uuid FK → `users`, null when the daily job writes it, `action` text, `entity` text, `entity_id` text, `before` jsonb null, `after` jsonb null, `request_id` text null, `created_at`, `updated_at`. There's no foreign key to the record, and no `deleted_at`.
- An index on `(entity, entity_id, created_at)`.
- `src/repositories/logs.repository.ts`: `create(entry, tx?)` and `listFor(entity, entityId)`, ordered by `created_at`. There is no update or delete method.
- The controller passes the request ID to the service along with the current user, so the service can put it on the row.
- Passwords and hashes are never written into `before` or `after` (PRD 05).
- **Done when:**
  - A service test writes a row inside a transaction. When the transaction rolls back, no row is left.
  - `listFor` returns a record's rows in order.

## Decisions

- None

## Open questions

- None
