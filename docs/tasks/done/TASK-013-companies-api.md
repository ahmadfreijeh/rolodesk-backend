# TASK-013: Sectors and companies API

> **Changed on 2026-12-26.** `POST /companies` is removed for now, because the UI has no way to add a company. The steps below that add one no longer apply. The two list routes stay.

- **Status:** Done
- **Depends on:** TASK-011, TASK-012
- **Sources:** [PRD 03](../../prd/03-experts-clients-projects.md), [architecture.md](../../engineering/architecture.md), [database.md](../../engineering/database.md)

## What

`GET /sectors` lists every sector. `GET /companies` returns a paged, searchable list of companies. `POST /companies` lets RAs add a company.

## Why

Users pick companies and sectors from the list (PRD 03). When an employer isn't on the list, RAs add it.

## How

- **Query validation:** add `validateQuery(schema)` to `src/middleware/validate.ts`, next to `validateBody`. Later list endpoints reuse it.
- **Paging:** `?page` and `?pageSize` as in architecture.md (Lists). The paging Zod schema lives in `src/schemas/` so every list reuses it.
- **Reads:** `GET /sectors` and `GET /companies` use `requireRole('RA', 'PM', 'CO')`.
  - `GET /sectors` isn't paged: the list is short and fixed.
  - `GET /companies?q=acme` matches the company name, partially and in any case (`ILIKE '%acme%'`).
  - A `pg_trgm` index on `companies.name`, in a hand-written migration step.
- **Add:** `POST /companies` uses `requireRole('RA')`. Body: `name`.
  - The service creates the company with a slug from the slug helper (TASK-012).
  - Returns 201 with the company.
  - No edit or delete: companies can't be changed in version 1.
- **Done when:**
  - An RA adds "Acme Motors" and gets the slug `acme-motors`. A second "Acme Motors" gets `acme-motors-2`.
  - `GET /companies?q=acm` finds Acme Motors.
  - `GET /companies?pageSize=101` returns 400.
  - An Admin gets 403 on the reads. A PM or CO gets 403 on `POST`.

## Decisions

- Partial matches in any case, with `ILIKE` and `pg_trgm`.
- Offset paging: `?page` and `?pageSize`, default 20, max 100, with the total in the response.
- `GET /sectors` returns `{ "items": [...] }`, without the paging fields (user decision, 2026-12-26).
- A company or sector in a response is `{ id, name, slug }` (user decision, 2026-12-26).
- Both lists are sorted by name A to Z, then by id (user decision, 2026-12-26).
- Two adds that race for the same slug: the loser gets `Conflict` (409) and the client retries (user decision, 2026-12-26).

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma` (trigram index declared so Prisma doesn't drop it)
  - `prisma/migrations/20261225225654_companies_name_trgm/migration.sql`
  - `src/middleware/validate.ts` (`validateQuery`)
  - `src/schemas/paging.schema.ts`
  - `src/schemas/companies.schema.ts`
  - `src/types/paging.types.ts`
  - `src/types/companies.types.ts`
  - `src/types/sectors.types.ts`
  - `src/repositories/companies.repository.ts`
  - `src/repositories/sectors.repository.ts`
  - `src/services/companies.service.ts`
  - `src/services/sectors.service.ts`
  - `src/controllers/companies.controller.ts`
  - `src/controllers/sectors.controller.ts`
  - `src/routes/companies.route.ts`
  - `src/routes/sectors.route.ts`
  - `src/app.ts`
- **Checks:** lint pass, typecheck pass, tests pass (28, none new)
- **Tests written:** None
- **API file:** added `GET /sectors`, `GET /companies` and `POST /companies`, plus the `Sector` and `Company` schemas and a `Lookups` tag

**Manual test steps**

1. Setup: run `npx prisma migrate dev` and `npm run seed`, and note the printed passwords. Sign in with `POST /auth/login` as `ra@`, `pm@`, `co@` and `admin@rolodesk.local` to get each token.
2. As RA, `POST /companies` with `{ "name": "Acme Motors" }`. Expected: 201 with `{ id, name: "Acme Motors", slug: "acme-motors" }`.
3. As RA, send the same request again. Expected: 201 with `slug: "acme-motors-2"`.
4. As PM, `POST /companies` with `{ "name": "Globex" }`. Expected: 403 `Forbidden`.
5. As CO, `GET /companies?q=acm`. Expected: 200 with both Acme Motors rows, and `page: 1`, `pageSize: 20`, `total: 2`.
6. `GET /companies?q=ACM` gives the same result, so the search ignores case.
7. `GET /companies?pageSize=101`. Expected: 400 `ValidationError` with an issue on `pageSize`. `?page=0` also gives 400.
8. `GET /companies?page=2&pageSize=5`. Expected: 200 with companies 6 to 10, sorted by name A to Z.
9. As CO, `GET /sectors`. Expected: 200 with `{ "items": [...] }` holding all 14 sectors, A to Z, and no paging fields.
10. As Admin, `GET /sectors` and `GET /companies`. Expected: 403 `Forbidden` on both.
11. As CO, `POST /companies`. Expected: 403 `Forbidden`.
12. As RA, `POST /companies` with `{ "name": "" }` and then `{ "name": "---" }`. Expected: 400 `ValidationError` on `name` for both.
13. Call any of the three endpoints with no `Authorization` header. Expected: 401 `Unauthorized`.
14. Check the index: `\d companies` in psql lists `companies_name_trgm_idx` as a gin index.
