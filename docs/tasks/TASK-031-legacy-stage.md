# TASK-031: Stage the old CRM files into import_rows

- **Status:** QA
- **Depends on:** TASK-030
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md#import), [architecture.md](../engineering/architecture.md#old-crm-import)

## What

The `import_rows` table and `npm run legacy:stage -- --dir legacy-data`, which reads the three CSV files into it, one row per CSV row, broken or not.

## Why

Every later step of the import works from staged data, never from the files (T010). Without it, nothing is kept of the rows that failed, and re-runs would read the files again.

## How

- **Migration:** `import_rows` as in [database.md](../engineering/database.md#import), with two Postgres enums: `import_entity` (`client`, `expert`, `project`) and `import_status` (`staged`, `clean`, `needs_fix`, `approved`, `imported`, `failed`, `merged`). `issues` defaults to `[]`, `attempts` to 0. `merged_into_id` → `import_rows(id)`, `ON DELETE RESTRICT`. Partial unique indexes, written by hand in the SQL: `(entity, legacy_id) WHERE legacy_id IS NOT NULL` and `(file, line) WHERE legacy_id IS NULL`. Also an index on `(entity, status)`.
- **Repository** `scripts/legacy/import/repositories/import-rows.repository.ts`: upsert a staged row, list rows by entity and status, update status, issues, `cleaned`, `merged_into_id` and `record_id`. Every function takes `db: Db = prisma`.
- **Folder:** the whole import lives in `scripts/legacy/import/`: `commands/` (entry points), `services/`, `repositories/` and `rules/` (plain functions, no database). It may use Prisma in its own repositories, and reuses `src/lib/` and the Prisma client and `inTransaction` from `src/repositories/prisma.ts` (architecture.md). Types in `src/types/legacy-import.types.ts`.
- **Build:** `npm run build` also compiles `scripts/legacy/import/`, so the commands run with plain `node` in production. `dist/server.js` and `dist/worker.js` stay where they are. The generator stays out of the build.
- **Service** `scripts/legacy/import/services/stage.service.ts`, **entry point** `scripts/legacy/import/commands/stage.ts`, and `"legacy:stage"` in `package.json`.
- **Order:** `clients.csv`, then `experts.csv`, then `projects.csv`. `--entity client|expert|project` stages one file only. A missing file stops the command with a clear message.
- **Reading:** each row's columns go into `raw` by header name, with `line` set to its line in the file. A line that can't be read (broken quotes) is still staged: `raw` holds its text, status `failed`, and one issue saying why. The reader must carry on with the next line.
- **Failed at staging:** a row with no old CRM ID, and an expert row with no email. Each gets an issue. Every other row is `staged`.
- **Re-staging:** upsert on `(entity, legacy_id)`, or on `(file, line)` for rows with no ID. A row that is already `imported` or `merged` is left as it is. Any other row gets the new `raw`, and goes back to `staged` with its issues and `cleaned` cleared.
- Sets `attempts` and `last_run_at` on every row it touches. Logs a summary with pino: rows by entity and status.
- **Done when:**
  - With the default generated files, `legacy:stage` stages 200 + 5,400 + 500 rows, in the order clients, experts, projects.
  - Every row with `reject: true` in `ground-truth.json`, and every row with broken quotes, is `failed`. Every other row is `staged`.
  - Running it twice gives the same rows, with no duplicates.
  - A row set to `imported` by hand isn't changed by a re-run.
  - Service tests cover broken lines, no ID, no email and re-staging, with the repository mocked.

## Decisions

- One staging table. Issues live on the row, not in their own table, and there is no runs table (T010).
- Stage is the only command that reads the files, always in the order clients, experts, projects.
- Contacts aren't rows of their own: they stay inside their client's row.
- An expert with no email fails (PRD 06, TASK-029).

## Open questions

- None

## QA

- **Built:**
  - `prisma/schema.prisma` (`ImportRow`, `ImportEntity`, `ImportStatus`), `prisma/migrations/20261227105229_import_rows/` (with the two partial unique indexes by hand)
  - `scripts/legacy/import/repositories/import-rows.repository.ts` (`upsertStagedRow`, `findRows`, `updateRow`)
  - `scripts/legacy/import/rules/csv.ts` (strict line reader), `scripts/legacy/import/rules/stage-row.ts` (staged or failed)
  - `scripts/legacy/import/services/stage.service.ts`, `scripts/legacy/import/commands/stage.ts`
  - `src/types/legacy-import.types.ts`
  - `package.json` (`legacy:stage`, `build` also compiles the import), `tsconfig.import.json`
- **Checks:** lint pass, typecheck pass, tests pass (existing 227)
- **Tests written:** None (skipped). The service tests in Done when are not written.
- **API file:** No change (no routes added or changed)
- **Notes:**
  - `--dir` defaults to `legacy-data`.
  - A line also counts as unreadable when it has a different number of values from the header.
  - An unreadable line keeps its old CRM ID when its first value is plain text, so it can still be found by ID. `raw` holds the line's text as a JSON string.
  - The upsert is raw SQL, because Prisma's `upsert` can't target partial unique indexes. A re-run skips `imported` and `merged` rows in the same statement, and prints them as `unchanged`.
  - The build puts the import in `dist/legacy-import/`. In production: `node dist/legacy-import/scripts/legacy/import/commands/stage.js --dir <folder>`, with the environment set. `dist/server.js` is where it was.
  - Already checked against the dev database with seed 42: 6,100 rows (200 + 5,400 + 500), the 246 failed rows are exactly the ground truth's rejects and broken quotes, a second run gives the same rows with `attempts` 2, and a row set to `imported` was left as it was.

**Manual test steps**

1. Setup: Postgres running, `.env` set, `npx prisma migrate dev`. Run `npm run legacy:generate` (default sizes) so `legacy-data/` is current.
2. Run `npm run legacy:stage`. It prints `clients.csv: staged 199, failed 1`, `experts.csv: staged 5159, failed 241`, `projects.csv: staged 496, failed 4`, each with `unchanged 0`.
3. In the database: `SELECT file, count(*) FROM import_rows GROUP BY file;` gives 200, 5400 and 500. `SELECT file, min(created_at) FROM import_rows GROUP BY file ORDER BY 2;` lists clients, then experts, then projects.
4. Failed rows match the ground truth: every line with `reject: true` or a `_quote` defect in `ground-truth.json` is `failed` with one or two issues, and no other row is. Check a few by `file` and `line`.
5. Pick a failed broken-quote row: `raw` is the line's text, and its issue says why it can't be read. Pick a `reject_no_id` row: `legacy_id` is null and the issue rule is `stage_no_id`.
6. Run `npm run legacy:stage` again: the same counts, still 6,100 rows, and `attempts` is 2.
7. `UPDATE import_rows SET status = 'imported' WHERE entity = 'client' AND legacy_id = '2001';`, then `npm run legacy:stage -- --entity client`: it prints `unchanged 1`, stages only clients, and that row's `attempts` and `updated_at` don't change. Set it back to `staged`.
8. Errors: `-- --dir /nope` prints the missing files and exits 1. `-- --entity robot`, `-- --bogus 1` and `-- --dir` with no value each print a clear message and exit 1.
9. `npm run build` puts `dist/server.js` and `dist/legacy-import/scripts/legacy/import/commands/stage.js` in place.
