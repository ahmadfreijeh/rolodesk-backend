# TASK-017: Client accounts and contacts

- **Status:** To do
- **Depends on:** TASK-011
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md)

## What

The `client_accounts` and `contacts` tables, and one route to list accounts with their contacts.

## Why

A project is ordered by a client account and has one main contact from that account (PRD 03). For now clients come from the seeder (TASK-020), not from the API.

## How

- **Tables:**
  - `client_accounts`: `id` uuid, `name`, `type` (a Postgres enum: consulting, fund, corporate), `deleted_at`, timestamps.
  - `contacts`: `id` uuid, `account_id` FK → `client_accounts`, `name`, `email`, `phone`, `deleted_at`, timestamps. Add a unique key on `(account_id, id)` so the composite foreign key in TASK-019 can point at it (database.md, Rules the database enforces).
- **Route:** `GET /clients` with `requireRole('RA', 'PM', 'CO')`. Paged, `?q` is a partial name match. Each item has its contacts (ID, name, email, phone).
- No create, edit or delete routes for now.
- **Done when:**
  - `GET /clients` lists accounts with their contacts, and `?q` narrows it.
  - Deleted accounts and contacts don't show.
  - An Admin gets 403.

## Decisions

- An account has a name and a type (consulting, fund or corporate). A contact has a name, email and phone.
- Clients are seeded for now (TASK-020). Create and edit routes come later.

## Open questions

- None
