# TASK-017: Client accounts and contacts

- **Status:** To do
- **Depends on:** TASK-011
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md)

## What

The `client_accounts` and `contacts` tables, with routes to create, edit, view and list accounts and their contacts.

## Why

A project is ordered by a client account and has one main contact from that account (PRD 03).

## How

- **Tables:**
  - `client_accounts`: `id` uuid, `name`, `type` (a Postgres enum: consulting, fund, corporate), `deleted_at`, timestamps.
  - `contacts`: `id` uuid, `account_id` FK → `client_accounts`, `name`, `email`, `phone`, `deleted_at`, timestamps. Add a unique key on `(account_id, id)` so the composite foreign key in TASK-019 can point at it (database.md, Rules the database enforces).
- **Account routes:**
  - `POST /clients` and `PATCH /clients/:id`: `requireRole('PM')`.
  - `GET /clients` (paged, `?q` is a partial name match) and `GET /clients/:id`: `requireRole('RA', 'PM', 'CO')`.
- **Contact routes:**
  - `POST /clients/:id/contacts` and `PATCH /clients/:id/contacts/:contactId`: `requireRole('PM')`.
  - `GET /clients/:id/contacts`: `requireRole('RA', 'PM', 'CO')`.
  - A contact that belongs to another account throws `NotFound` (404).
- No delete routes.
- **Done when:**
  - A PM creates an account of type `fund` (201) and edits its name. A type outside the three values returns 400.
  - A PM adds a contact to the account, and it shows in that account's list.
  - Editing a contact through another account's URL returns 404.
  - An RA gets 403 on every write and 200 on the lists.

## Decisions

- An account has a name and a type (consulting, fund or corporate). A contact has a name, email and phone.
- No deletes in this phase.

## Open questions

- None
