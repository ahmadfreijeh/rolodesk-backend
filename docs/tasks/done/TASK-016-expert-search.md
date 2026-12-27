# TASK-016: Expert list and search

- **Status:** Done
- **Depends on:** TASK-014, TASK-015
- **Sources:** [PRD 03](../../prd/03-experts-clients-projects.md), [database.md](../../engineering/database.md), [architecture.md](../../engineering/architecture.md)

## What

`GET /experts` returns a paged list of experts, filtered by name, employer and sector.

## Why

RAs need to find experts by name, by current or past employer, and by sector (PRD 03).

## How

- **Route:** `GET /experts` with `requireRole('RA', 'PM', 'CO')` and `validateQuery` (TASK-013).
- **Filters,** which can be combined:
  - `name`: a partial match on the expert's name, in any case.
  - `company`: a partial match on the company name, for any role that isn't deleted, current or past.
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

## QA

- **Built:**
  - `prisma/schema.prisma` (trigram index declared so Prisma doesn't drop it)
  - `prisma/migrations/20261225231531_experts_name_trgm/migration.sql`
  - `src/schemas/experts.schema.ts` (`listExpertsQuery`)
  - `src/types/experts.types.ts` (`ListExpertsQuery`, `FindExpertsInput`, `ExpertListItem`)
  - `src/repositories/experts.repository.ts` (`findExperts`)
  - `src/services/experts.service.ts` (`listExperts`)
  - `src/controllers/experts.controller.ts` (`getExperts`)
  - `src/routes/experts.route.ts` (`GET /experts`)
- **Checks:** lint pass, typecheck pass, tests pass (28, none new)
- **Tests written:** None
- **API file:** added `GET /experts` and the `ExpertListItem` schema

**Choices made while building**

- Sorted by name A to Z, then ID, like `GET /companies`.
- An unknown sector slug returns an empty list, not an error. An empty filter means no filter.
- Each item's compliance is the full `{ termsSignedAt, conflictCheckPassed, status }` object, the same as other expert reads.

**Manual test steps**

1. Setup: expert "John Smith" in the automotive sector, with a past role (with an end date) at "Acme Motors". A second expert named "Johnny Other" in another sector.
2. `GET /experts?name=joh`. Expected: both experts. `?name=JOH` gives the same.
3. `GET /experts?company=acme`. Expected: John Smith, with `currentRoles: []`.
4. `GET /experts?sector=automotive&name=joh`. Expected: only John Smith.
5. The response holds `items`, `page`, `pageSize` and `total`. `?pageSize=101` gives 400.
6. Delete John's Acme role, then `?company=acme`. Expected: no match.
7. As CO and PM: 200. As Admin: 403. No token: 401.
8. `\d experts` in psql lists `experts_name_trgm_idx` as a gin index.
