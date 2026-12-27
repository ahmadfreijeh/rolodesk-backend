# TASK-017: Client accounts and contacts

- **Status:** Done
- **Depends on:** TASK-011
- **Sources:** [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md)

## What

The `client_accounts` and `contacts` tables, and one route to list accounts with their contacts.

## Why

A project is ordered by a client account and has one main contact from that account (PRD 03). For now clients come from the seeder (TASK-020), not from the API.

## How

- **Tables:**
  - `client_accounts`: `id` uuid, `name`, `type` (a Postgres enum: consulting, fund, corporate), `deleted_at`, timestamps.
  - `contacts`: `id` uuid, `account_id` FK → `client_accounts`, `name`, `email`, `phone`, `deleted_at`, timestamps. Add a unique key on `(account_id, id)` so the composite foreign key in TASK-019 can point at it (database.md, Rules the database enforces).
- **Route:** `GET /clients` with `requireRole('RA', 'PM')`. Paged, `?q` is a partial name match. Each item has its contacts (ID, name, email, phone).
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

## QA

- **Built:**
  - `prisma/schema.prisma` (`ClientAccountType` enum, `ClientAccount`, `Contact` with unique `(account_id, id)`)
  - `prisma/migrations/20261226061709_clients/migration.sql`
  - `src/types/clients.types.ts`
  - `src/repositories/clients.repository.ts`
  - `src/services/clients.service.ts`
  - `src/schemas/clients.schema.ts`
  - `src/controllers/clients.controller.ts`
  - `src/routes/clients.route.ts`
  - `src/app.ts` (registers the clients router)
  - `docs/api/openapi.json`
- **Checks:** lint pass, typecheck pass, tests pass (existing suite; none added)
- **Tests written:** None
- **API file:** added `GET /clients`, the `Clients` tag, and the `ClientAccount` and `Contact` schemas. Other endpoints checked against `src/routes/` and the Zod schemas: no change needed.

**Manual test steps**

1. Setup: run `npx prisma migrate dev`. There is no client seeder yet (TASK-020), so add rows by hand, for example in `npx prisma studio` or SQL:
   - account "Northwind Capital" (`fund`) with contacts "Jane Doe" and "Sam Lee"
   - account "Acme Consulting" (`consulting`) with one contact
   - account "Old Client" (`corporate`) with `deleted_at` set
   - on Northwind, set `deleted_at` on "Sam Lee"
2. Sign in as the seeded RA and PM in turn (`POST /auth/login`), and call `GET /clients` with each token. As the seeded CO, the same call gives 403.
3. Expect 200 with `{ items, page: 1, pageSize: 20, total: 2 }`: Acme Consulting then Northwind Capital (name A to Z), each with `id`, `name`, `type` and `contacts` (`id`, `name`, `email`, `phone`).
4. Deleted rows: "Old Client" is not listed, and Northwind's contacts hold only "Jane Doe".
5. Search: `GET /clients?q=north` (and `?q=NORTH`) returns only Northwind Capital, `total: 1`. `?q=` returns both accounts.
6. Paging: `GET /clients?pageSize=1&page=2` returns Northwind Capital only, `total: 2`. `?pageSize=101` or `?page=0` returns 400 `ValidationError`.
7. Admin: sign in as the seeded Admin and call `GET /clients`. Expect 403 `Forbidden`.
8. No token: `GET /clients` without `Authorization` returns 401.
9. Composite key: in SQL, `INSERT INTO contacts` with the same `(account_id, id)` as an existing contact fails, and the unique index `contacts_account_id_id_key` exists.
