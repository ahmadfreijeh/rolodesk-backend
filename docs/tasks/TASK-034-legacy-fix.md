# TASK-034: Apply fixes and merge duplicates in import_rows

- **Status:** To do
- **Depends on:** TASK-033
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md#import)

## What

`npm run legacy:fix`, which writes the suggested fixes into each row's `cleaned` record, merges accepted duplicates, and moves every row with nothing left to fix to `approved`.

## Why

Analyse only suggests. Something must apply the certain fixes on its own, and the guesses only when a person says yes, without touching `raw` or the real tables (T010).

## How

- **Service** `scripts/legacy/import/services/fix.service.ts`, **entry point** `scripts/legacy/import/commands/fix.ts`, `"legacy:fix"` in `package.json`. Options: `--entity`, `--dry-run`, `--accept <issue types>` (comma-separated, e.g. `--accept company_spelling,duplicate_email`).
- **Rows it picks:** `needs_fix`, in the order clients, experts, projects.
- **Applying:** start from `cleaned` if set, otherwise a copy of `raw`. For each issue with a `cleaned` value that is certain, or whose type is in `--accept`, write the value into the record and set `applied: true`. Save the record in `cleaned`. `raw` is never changed.
- **Merging** (an accepted `duplicate_*` issue):
  - The later row becomes `merged`, with `merged_into_id` pointing at the earlier row.
  - The earlier row takes the later row's values for any blanks it has. Where both have a value, the earlier row keeps its own. The earlier row's `cleaned` is updated and an issue records what it took, from which row.
  - If the earlier row is itself `merged`, the link goes to the row it was merged into, so there's never a chain.
- **Approved:** a row is `approved` when every issue is applied. Any other row stays `needs_fix`. Issues with no fix are never applied here: a person sets `cleaned` and analyse runs again.
- The row and any row merged into it are saved in one transaction.
- `--dry-run` prints what would be applied and merged, by issue type, and saves nothing.
- **Done when:**
  - Running `legacy:fix` with no `--accept` applies only certain fixes, and no row becomes `merged`.
  - With `--accept duplicate_email`, each later row with that issue becomes `merged` and points at the right row, which fills its blanks from it.
  - `raw` is identical before and after on every row.
  - Running it twice changes nothing the second time.
  - Service tests cover certain, accepted and not accepted issues, merging and blank filling, with the repository mocked.

## Decisions

- Certain fixes are applied on their own. Guesses only by issue type with `--accept` (PRD 06).
- A merged duplicate is never imported. Its `merged_into_id` points at the row that stays.
- There's one status for duplicates, `merged`: exact copies too.
- A reviewer's own fixes go into `cleaned` in the database until a review screen exists.

## Open questions

- None
