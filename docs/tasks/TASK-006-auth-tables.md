# TASK-006: Roles and users tables

- **Status:** To do
- **Depends on:** TASK-002
- **Sources:** [PRD 01](../prd/01-login-roles-access.md), [database.md](../engineering/database.md#login-and-access), [T009](../engineering/tdr/T009-jwt-access-token.md), [T007](../engineering/tdr/T007-soft-delete.md)

## What

The `roles` and `users` tables in the Prisma schema, with a migration. No other tables.

## Why

Sign-in needs users with a role, and a `token_version` to sign them out (PRD 01, T009). There is no sessions table. Only the tables this feature uses are added now. `role_permissions`, `logs` and the rest come with their own features.

## How

- `prisma/schema.prisma`: two models, mapped to snake_case table and column names as in database.md:
  - `roles`: `id` int PK, `name` text unique (RA, PM, CO, Admin), `created_at`, `updated_at`.
  - `users`: `id` uuid PK, `email` text, `password_hash` text, `name` text, `role_id` int FK → `roles`, `time_zone` text not null default `'UTC'`, `token_version` int not null default 0, `deleted_at` timestamptz null, `created_at`, `updated_at`.
- `created_at` and `updated_at` are `timestamptz` defaulting to `now()`, with `@updatedAt` on `updated_at` (database.md, Common columns).
- Foreign keys use `ON DELETE RESTRICT` (T007).
- No unique on `users.email` in Prisma. A hand-written step in the migration adds a unique index on `lower(email) WHERE deleted_at IS NULL` (database.md, Rules the database enforces).
- Create the migration with `npx prisma migrate dev`.

**Done when:**

- `npx prisma migrate dev` applies cleanly on an empty database and creates the two tables.
- Inserting two active users with emails `A@x.com` and `a@x.com` fails; the second insert works once the first has `deleted_at` set.
- `npm run typecheck` passes.

## Decisions

- Only `roles` and `users` now; no `role_permissions` (permissions come later).
- No `sessions` table: login uses a JWT (T009). `users.token_version` is added now for sign-out.
- `users.time_zone` is added now, not null, default `UTC`.
- The restricted database user (T007 grants) still waits, as in TASK-002.

## Open questions

- None
