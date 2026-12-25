# TASK-016: Expert list and search

- **Status:** To do
- **Depends on:** TASK-014, TASK-015
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md), [architecture.md](../engineering/architecture.md)

## What

`GET /experts` returns a paged list of experts, filtered by name, employer and sector.

## Why

RAs need to find experts by name, by current or past employer, and by sector (PRD 03).

## How

- **Route:** `GET /experts` with `requireRole('RA', 'PM', 'CO')` and `validateQuery` (TASK-013).
- **Filters,** which can be combined:
  - `name`: a partial match on the expert's name, in any case.
  - `company`: a partial match on the company name or its other names, for any role that isn't deleted, current or past.
  - `sector`: a sector slug.
- Paged as in architecture.md (Lists). Each item shows the name, country, sectors, current roles and compliance status.
- A `pg_trgm` index on `experts.name`.
- Deleted experts, deleted roles and deleted sector links never match.
- **Done when:**
  - `?name=joh` finds "John Smith".
  - `?company=acme` finds an expert who used to work at Acme Motors.
  - `?sector=automotive&name=joh` returns only experts who match both.
  - The response holds `items`, `page`, `pageSize` and `total`.

## Decisions

- Partial matches in any case.
- Offset paging.

## Open questions

- None
