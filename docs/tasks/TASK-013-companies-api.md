# TASK-013: Sectors and companies API

- **Status:** To do
- **Depends on:** TASK-011, TASK-012
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [architecture.md](../engineering/architecture.md), [database.md](../engineering/database.md)

## What

`GET /sectors` lists every sector. `GET /companies` returns a paged, searchable list of companies. `POST /companies` lets RAs and PMs add a company with its other names.

## Why

Users pick companies and sectors from the list (PRD 03). When an employer isn't on the list, RAs and PMs add it, with other names so the later import can match it.

## How

- **Query validation:** add `validateQuery(schema)` to `src/middleware/validate.ts`, next to `validateBody`. Later list endpoints reuse it.
- **Paging:** `?page` and `?pageSize` as in architecture.md (Lists). The paging Zod schema lives in `src/schemas/` so every list reuses it.
- **Reads:** `GET /sectors` and `GET /companies` use `requireRole('RA', 'PM', 'CO')`.
  - `GET /sectors` isn't paged: the list is short and fixed.
  - `GET /companies?q=acme` matches the company name or any of its other names, partially and in any case (`ILIKE '%acme%'`). Each company appears once, with its other names.
  - A `pg_trgm` index on `companies.name` and `company_aliases.name`, in a hand-written migration step.
- **Add:** `POST /companies` uses `requireRole('RA', 'PM')`. Body: `name`, and `aliases` (a list of names, may be empty).
  - In one transaction, the service creates the company with a slug from the slug helper (TASK-012), then its aliases.
  - A name already used as an other name (compared in lower case) throws `Conflict` (409), naming it.
  - Returns 201 with the company and its other names.
  - No edit or delete: companies can't be changed in version 1.
- **Done when:**
  - An RA adds "Acme Motors" with the other name "Acme" and gets the slug `acme-motors`. A second "Acme Motors" gets `acme-motors-2`.
  - Adding the other name "ACME" again returns 409, and no company is created.
  - `GET /companies?q=acm` finds Acme Motors by its name and by "Acme", and lists it once.
  - `GET /companies?pageSize=101` returns 400.
  - An Admin gets 403 on the reads. A CO gets 403 on `POST`.

## Decisions

- Partial matches in any case, with `ILIKE` and `pg_trgm`.
- Offset paging: `?page` and `?pageSize`, default 20, max 100, with the total in the response.

## Open questions

- None
