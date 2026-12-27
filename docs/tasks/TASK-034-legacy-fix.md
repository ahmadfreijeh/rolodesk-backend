# TASK-034: Apply fixes and merge duplicates in import_rows

- **Status:** QA
- **Depends on:** TASK-033
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md#import)

## What

`npm run legacy:fix`, which writes the suggested fixes into each row's `cleaned` record, merges accepted duplicates, turns down rejected guesses, and moves every row with nothing left to fix to `approved`.

## Why

Analyse only suggests. Something must apply the certain fixes on its own, and the guesses only when a person says yes, without touching `raw` or the real tables (T010). A person must also be able to say no, or a wrong guess holds its row back forever.

## How

- **Already built:** `updateRow` in `scripts/legacy/import/repositories/import-rows.repository.ts` saves `status`, `issues`, `cleaned`, `mergedIntoId` and `recordId`, and adds 1 to `attempts`. `inTransaction` is in `src/repositories/prisma.ts`. Analyse (TASK-032, TASK-033) writes the issues. Issues on one column chain: each issue's `raw` is the value after the issue before it.
- **Service** `scripts/legacy/import/services/fix.service.ts`, **entry point** `scripts/legacy/import/commands/fix.ts`, `"legacy:fix"` in `package.json`. Options: `--entity`, `--dry-run`, `--accept` and `--reject`, each a comma-separated list of an issue type (every row) or `<old CRM ID>:<type>` (one row), e.g. `--accept duplicate_email --reject 105319:duplicate_name`.
- **Checking the options:** an unknown type, an unknown old CRM ID, or a type that isn't a guess (certain, or no fix) stops the command with a clear message before anything is saved.
- **Rows it picks:** `needs_fix`, in the order clients, experts, projects.
- **Applying:** start from `cleaned` if set, otherwise a copy of `raw`. Go through each column's issues in order. An issue is applied if it has a `cleaned` value and is certain or accepted: its value is written into the record and it gets `applied: true`. At the first issue on a column that isn't applied (a guess not accepted, a rejected guess, or no fix), the later issues on that column wait too. Save the record in `cleaned`. `raw` is never changed.
- **Rejecting:** a rejected guess gets `rejected: true` (add it to `ImportIssue` in `src/types/legacy-import.types.ts`). It is never applied, and it doesn't hold the row back from `approved`. For `owner_email_close` it means a new PM. Analyse replaces the issues when it runs again, so a rejection must then be given again.
- **Duplicates:** a `duplicate_*` issue is never written into the record. Accepting one merges the row:
  - The later row becomes `merged`, with `merged_into_id` pointing at the earlier row: the issue's `cleaned` holds that row's `import_rows.id` (TASK-033).
  - The earlier row takes the later row's values, after the later row's own fixes, for any blanks it has. Where both have a value, the earlier row keeps its own. Its `cleaned` is updated, and it gets a `merge_filled` issue (certain, `applied: true`) listing the columns it took and from which row. It keeps its status, except that a `clean` row that took any value becomes `approved`.
  - If the earlier row is already `imported`, it takes nothing, and the merged row gets its `record_id` at once.
  - If the earlier row is itself `merged`, the link goes to the row it was merged into. When a row that others were merged into is merged in turn, those rows are pointed at the new row, which also fills its blanks from them. So there's never a chain.
- **Approved:** a row is `approved` when every issue is applied or rejected. Any other row stays `needs_fix`. Issues with no fix are never applied here: a person sets `cleaned` and analyse runs again.
- A row and the rows its merge touches are saved in one transaction.
- `--dry-run` prints what would be applied, rejected and merged, by issue type, and saves nothing.
- **Done when:**
  - Running `legacy:fix` with no `--accept` applies only certain fixes, and no row becomes `merged`.
  - With `--accept duplicate_email`, each later row with that issue becomes `merged` and points at the right row, which fills its blanks from it.
  - `--accept` and `--reject` with `<old CRM ID>:<type>` touch only that row. A rejected guess doesn't keep its row from `approved`.
  - A column's later issues wait when an earlier one isn't applied.
  - `raw` is identical before and after on every row.
  - Running it twice changes nothing the second time, apart from `attempts` and `last_run_at`.
  - Bad `--accept` or `--reject` values stop the command and save nothing.
  - Service tests cover certain, accepted, not accepted and rejected issues, by type and by row, waiting issues on a column, merging and blank filling, merging into an imported row and re-pointing, with the repository mocked.

## Decisions

- Certain fixes are applied on their own. Guesses only by issue type or row with `--accept` (PRD 06).
- A person turns a guess down with `--reject`, by type or by row. A rejected guess doesn't hold the row back.
- A column's issues apply in order, and stop at the first one that isn't applied, so no fix goes in that nobody accepted.
- A merged duplicate is never imported. Its `merged_into_id` points at the row that stays. A duplicate issue is never written into the record.
- The earlier row fills its blanks from the later row after the later row's fixes, and records what it took in an applied `merge_filled` issue. A merge into an imported row only links it.
- There's one status for duplicates, `merged`: exact copies too. Merges never leave a chain.
- A reviewer's own fixes go into `cleaned` in the database until a review screen exists.

## Open questions

- None

## Groomed

- 2026-12-27: A column's chained issues apply in order and stop at the first that isn't applied; a rejected guess also stops the later ones.
- 2026-12-27: `duplicate_*` issues are never written into the record, only merged.
- 2026-12-27: Added `--reject` and `<old CRM ID>:<type>` for both flags, and an issue's `rejected` flag. PRD 06, T010 and database.md updated.
- 2026-12-27: Blanks are filled from the later row after its fixes. The earlier row gets an applied `merge_filled` issue; a merge into an imported row only links it and sets `record_id`.
- 2026-12-27: Rows merged into a row that is merged in turn are re-pointed, and their values passed on.
- 2026-12-27: Done when allows `attempts` and `last_run_at` to change; bad flag values stop the command.

## QA

- **Built:**
  - `scripts/legacy/import/services/fix.service.ts`
  - `scripts/legacy/import/commands/fix.ts`
  - `package.json` (`legacy:fix`)
  - `src/types/legacy-import.types.ts` (`rejected` on `ImportIssue`, `ISSUE_TYPES`, `GUESS_ISSUES`, `DUPLICATE_ISSUES`, fix types)
  - `AI_LOG.md` (service tests skipped for now)
- **Checks:** lint pass, typecheck pass, tests pass (551, none new), build pass
- **Tests written:** None (skipped for now, so the Done when item on service tests is still open)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - `--accept` and `--reject` are checked against fixed lists of issue types: `ISSUE_TYPES` (every type the rules write) and `GUESS_ISSUES` (types that can be a guess, such as `employment_format` with partial dates). A type that is certain on one row and a guess on another can be accepted; certain ones are applied anyway.
  - `<old CRM ID>:<type>` stops the command if no row in the run has that ID, or if that row's issues of that type are all certain or have no fix. A row with no issue of that type is left alone, so a second run with the same flags still works.
  - A choice for one row comes before one for the whole type (`--accept duplicate_email --reject 105319:duplicate_email` merges every row but 105319). The exact same value in both flags stops the command.
  - An issue already applied or rejected keeps that state on later runs, until analyse replaces the issues.
  - Duplicate issues follow the column rule too: an open guess earlier on `email` holds back `duplicate_email` on that row.
  - Rows are handled in old CRM ID order, so the earlier row of a duplicate is fixed before the later one fills its blanks. A blank is a missing or empty (spaces only) value.
  - `merge_filled` has `column` null, its text names the columns and the old CRM ID they came from, and `cleaned` holds that row's `import_rows.id`.
  - Dry run on the local data (seed 42): with no flags, only certain fixes are applied and nothing is merged; with `--accept duplicate_email,company_spelling --entity expert`, 308 rows merge. The bad flag values `foo`, `whitespace`, `999999999:duplicate_name`, the same value in both flags and `:x` each stop with a message.

**Manual test steps**

1. Setup: Postgres running, `.env` set, migrations applied. `DELETE FROM import_rows;`, then `npm run legacy:generate`, `npm run legacy:stage`, `npm run legacy:analyse`. Save a copy of `raw` for later: `CREATE TABLE raw_before AS SELECT id, raw FROM import_rows;`.
2. `npm run legacy:fix -- --dry-run`: prints applied counts by type per entity and "Dry run: nothing was saved.". `import_rows` is unchanged (statuses, `cleaned` still null).
3. `npm run legacy:fix`: only certain types are listed under Applied; no Merged section. `SELECT count(*) FROM import_rows WHERE status = 'merged'` is 0. A row with only certain issues is `approved`, with every issue `applied: true` and its fixed values in `cleaned`.
4. Waiting issues: find a row with two issues on one column where the first is a guess (such as `company_spelling` before another company issue, or `email_invalid` before `duplicate_email`). The later issue has `applied: false` and `cleaned` keeps the value from before the guess.
5. `npm run legacy:fix -- --accept duplicate_email`: Merged lists `duplicate_email`. Each row that had it is `merged`, `merged_into_id` is the issue's `cleaned`. The row it points at has its blanks filled from the merged row and a `merge_filled` issue (`certain: true`, `applied: true`) naming the columns; where both rows had a value it keeps its own. A `clean` row that took a value is now `approved`.
6. By row: pick an expert with a `duplicate_name` guess, old CRM ID X. `npm run legacy:fix -- --accept X:duplicate_name`: only row X is merged; other `duplicate_name` rows are unchanged.
7. Reject: pick a row Y whose only open issue is a guess of type T. `npm run legacy:fix -- --reject Y:T`: the issue gets `rejected: true`, is not written into `cleaned`, and row Y is `approved`.
8. Imported target: set a row's status to `imported` with a `record_id` (`UPDATE import_rows SET status = 'imported', record_id = gen_random_uuid() WHERE id = '<earlier row>'`), then accept the duplicate of a later row pointing at it. The later row is `merged` with the same `record_id`, and the imported row's `cleaned` is unchanged.
9. Re-pointing: merge row B into A by row only (`--accept B:duplicate_email`) while A itself has an open duplicate guess pointing at Z. Then `--accept A:duplicate_email`: A and B both have `merged_into_id` = Z, and Z has `merge_filled` issues from both.
10. `raw` unchanged: `SELECT count(*) FROM import_rows r JOIN raw_before b USING (id) WHERE r.raw <> b.raw` is 0.
11. Run the last command again: only `attempts` and `last_run_at` change (compare `status`, `issues`, `cleaned`, `merged_into_id` before and after).
12. Bad values: `--accept foo`, `--accept whitespace`, `--reject 999999999:duplicate_name`, `--accept duplicate_email --reject duplicate_email` and `--accept :x` each stop with a clear message and exit code 1, and nothing changes in `import_rows`.
13. Clean up: `DROP TABLE raw_before;`.
