# T010: Import through a staging table

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

The old CRM export is messy: duplicate experts, companies under many names, mixed date and rate formats, blanks in required values, broken references and a few unreadable lines (PRD 06). Some fixes are certain, others are guesses a person must accept. There is no review screen yet, and the import must be safe to run again and again until the data is right.

## Decision

- **A staging table, `import_rows`.** Every CSV row is staged as one row with its full record in `raw` (jsonb), even if it is broken. Later steps never read the CSV files again.
- **Issues live on the row.** `issues` is a jsonb list on `import_rows`, not a separate table. Each issue has the column, raw value, problem, cleaned value, rule, and whether it is certain and applied.
- **`cleaned` beside `raw`.** Fixes go into a `cleaned` copy of the record. `raw` is never changed, so the original stays for checking.
- **Four commands:** `legacy:stage`, `legacy:analyse`, `legacy:fix`, `legacy:import`. Only import writes to the real tables. Each runs clients, then experts, then projects, and takes `--entity`. Analyse, fix and import take `--dry-run`.
- **The status says what to do next:** `staged`, `clean`, `needs_fix`, `approved`, `imported`, `failed`, `merged`. Each command picks its rows by status, so a re-run continues where the last one stopped.
- **Certain fixes are applied, guesses are only suggested.** Fix applies a guess only when told to, by issue type or for one row (`--accept`). A person turns a guess down the same way (`--reject`), so a wrong guess doesn't hold the row back.
- **Nothing is merged on its own.** A likely duplicate is a guess. Once accepted, the later row becomes `merged` with `merged_into_id` pointing at the row that stays.
- **No runs table.** Each row keeps `attempts` and `last_run_at`. Each command logs a summary of counts by status (T005).
- **Commands, not a job, for now.** The import runs as CLI commands that call services, like the daily job does (T004).
- **Its own folder, outside the layers.** The whole import lives in `scripts/legacy/import/` with its own repositories, which use Prisma and write straight to the app's tables. It doesn't go through the app's services (an exception to T001), because it is used once for the move and then dropped. `npm run build` compiles it so it can run in production.

## Why

- **Every row is accounted for.** A row that fails or waits for review is still in the table, with the reason, so nothing is lost silently.
- **Re-runs are cheap and safe.** Rules can be improved and run again on the staged data without new files and without double imports.
- **People decide the guesses.** A wrong merge or a wrong company match is hard to undo once it is in the real tables, so guesses wait for a yes.
- **One place to look.** Keeping issues and status on the row means one query shows a row's whole story.
- **Easy to drop.** With the import in one folder that nothing in `src/` depends on, it can be deleted after the move without touching the app.
- **Ready for a review screen.** The staged record, its issues and their suggested fixes are what a review screen needs later.

## Alternatives considered

- **Import straight from the CSV files.** Simpler, but every re-run reads and checks the files again, and there is nowhere to keep what was wrong with a row.
- **A separate `import_issues` table.** Easier to query issues across rows, but one more table and join for little gain at this size.
- **An `import_runs` table.** Shows what each run did, but the status on each row already says what happened. The run summary goes to the logs.
- **A `legacy_id` column on each real table.** Simple to upsert, but it adds import-only columns to experts, clients and projects, and keeps nothing for rows that failed.
- **Accept guesses by issue type only.** Simpler, but one wrong guess of a type means all of them are taken or none, and there is no way to say no.
- **Merge duplicates on email or phone without asking.** Faster, but false merges join two people's data and are hard to undo.
- **The import inside `src/`, split across the layers.** Follows T001, but spreads one-off code across the app's services and repositories, where it stays after the move.
- **A BullMQ job.** Retries and job state, but more moving parts while there is no screen to start it from. It may come later.

## Trade-offs

- `import_rows` holds a full copy of the export, including personal data, as long as it is kept.
- Issues in jsonb are harder to query and can't be checked by the database.
- Without a review screen, guesses are accepted or rejected by issue type or by row on the command line, or handled by editing `cleaned` in the database.
- Records changed in the old CRM after import are not updated.
- The import skips the app's services, so it must keep the same rules itself (such as a rate's decimals and the main contact's account). The database checks back up the ones that must never break.

## Changed

- 2026-12-27: The import moved from `src/` to its own folder, `scripts/legacy/import/`, with its own repositories that use Prisma, and is compiled by `npm run build` — it is used once and then dropped, so it shouldn't spread into the app's layers.
- 2026-12-27: Guesses can be accepted for one row and rejected with `--reject`, by type or by row — accepting by type alone applied a guess to every row, and a wrong guess kept its row `needs_fix` forever.
