# TASK-032: Analyse staged rows: values and picklists

- **Status:** QA
- **Depends on:** TASK-031
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [T010](../engineering/tdr/T010-import-staging-table.md), [database.md](../engineering/database.md)

## What

`npm run legacy:analyse`, which checks every value on each staged row and writes its issues with a suggested fix, then sets the row to `clean` or `needs_fix`. This task covers values within one row. Matching against other rows and records is TASK-033.

## Why

Most of the mess in the export is in single values (PRD 06). Each one must be found, cleaned where the answer is certain, and written down, before anything goes into the real tables.

## How

- **Service** `scripts/legacy/import/services/analyse.service.ts`, **entry point** `scripts/legacy/import/commands/analyse.ts`, `"legacy:analyse"` in `package.json`. Options: `--entity`, `--dry-run`.
- **Rows it picks:** `staged`, `clean`, `needs_fix` and `failed` rows that have `cleaned` set. It reads `cleaned` when set, otherwise `raw`. It replaces the row's issues each run, and runs clients, then experts, then projects.
- **Rules** are plain functions in `scripts/legacy/import/rules/`, one file per kind. Each returns a list of issues: `{ column, raw, issue, cleaned, applied_rule, certain, applied: false }`.
- **Certain:**
  - Rates with a symbol, code or word (`$450`, `450 GBP`, `60,000 yen`, `KD 45.500`), and `4.5k`, as long as the currency matches the row's `currency`.
  - Dates in another format that can only be read one way (`4 Mar 2019`, `2019-03-04`, `25/03/2019`).
  - `created_at` with an offset or zone name, converted to UTC. With no zone, read as UTC (still written as an issue).
  - Stray whitespace. Garbled accents (`JosÃ©`) when re-reading the text as UTF-8 gives a valid result.
  - Picklist spellings on the committed synonym maps in `scripts/legacy/import/rules/`: the 14 sectors, countries (to one English name), client type (`consulting`, `fund`, `corporate`) and project status (`Open`, `Closed`).
- **Guesses:**
  - A slash date where both parts can be a month (`03/04/2019`). The suggestion uses the country's usual order: month first for the United States and Canada, day first for everyone else.
  - An invalid email or phone with an obvious fix (`@@`).
  - A rate in a currency other than the row's.
  - A rate with more decimals than its currency allows (`src/lib/currency.ts`), with the rounded value as the suggestion.
- **No fix:**
  - Blank required values: expert name, phone, rate or currency; contact name, email or phone; project budget.
  - Impossible dates, emails or phones that can't be fixed, and picklist spellings not on the maps.
  - Employment text: each role must give a company name, job title, start date and end date (or "present"), in any of the separators and orders in the data. A role that can't be read, or ends before it starts, has no fix. An expert with no readable sector has no fix.
- **Status:** a row with no issues is `clean`. One with any issue, even a certain one, is `needs_fix`. A row that can't be used at all stays `failed`.
- `--dry-run` prints the counts by status and issue type, and saves nothing.
- **Done when:**
  - Unit tests in `tests/legacy/import/` cover each rule above, including the certain and guess cases.
  - On the default generated files, every value defect of these kinds in `ground-truth.json` has an issue on the same row and column: date and time zone, email, phone, rate, employment text, garbled text, whitespace and drifted picklist.
  - No `clean` row has a defect of these kinds in `ground-truth.json`.
  - Running it twice gives the same issues.

## Decisions

- Issues are saved whether the fix is certain or only suggested. Each one says which rule found it (T010).
- A blank required value isn't imported: the row waits as `needs_fix` (PRD 06).
- Picklists are mapped through committed synonym maps. An unknown spelling is an issue with no fix.
- `created_at` with no zone is read as UTC and written down as an issue.
- Employment text in another readable format is an issue, with the standard text (`YYYY-MM-DD to YYYY-MM-DD|present: Title at Company`, joined by `; `) as the fix. Certain when every date is a full date. A month and year, or a year only, fills the 1st of the month or 1 January, and the fix is a guess.
- A valid phone starts with `+`, holds only digits, spaces and hyphens, and has 8 to 15 digits. Guess fixes: a letter O for a 0, and a number pasted twice gives the first copy.
- An email is valid if `z.email()` accepts it. Guess fixes: `@@` and ` at ` become `@`.

## Open questions

- None

## QA

- **Built:**
  - `scripts/legacy/import/rules/issues.ts`, `text.ts`, `picklists.ts`, `dates.ts`, `contacts.ts`, `rates.ts`, `employment.ts`, `analyse-row.ts`
  - `scripts/legacy/import/rules/stage-row.ts` (the failure checks moved to `unusable`, so analyse reuses them)
  - `scripts/legacy/import/services/analyse.service.ts`, `scripts/legacy/import/commands/analyse.ts`
  - `src/types/legacy-import.types.ts` (`ImportRecord`, `RuleResult`, `EmploymentRole`, `AnalyseOptions`, `AnalyseSummary`)
  - `package.json` (`legacy:analyse`)
- **Checks:** lint pass, typecheck pass, tests pass (437, 210 of them new), build pass
- **Tests written:** `tests/legacy/import/` `text.test.ts`, `picklists.test.ts`, `dates.test.ts`, `contacts.test.ts`, `rates.test.ts`, `employment.test.ts`, `analyse-row.test.ts`, `analyse.service.test.ts` (repository mocked)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - Issue types are the `applied_rule` names: `whitespace`, `garbled_text`, `picklist_spelling`, `picklist_unknown`, `sectors_none`, `date_format`, `date_ambiguous`, `date_impossible`, `date_unreadable`, `created_at_format`, `created_at_offset`, `created_at_zone_name`, `created_at_no_zone`, `created_at_zone_unknown`, `created_at_unreadable`, `email_invalid`, `phone_invalid`, `rate_format`, `rate_other_currency`, `rate_decimals`, `rate_unreadable`, `employment_format`, `employment_dates`, `employment_unreadable`, `required_blank`, `record_unreadable`.
  - Each issue's `raw` is the value the rule was given, and `cleaned` the value after its fix, so a column with two issues (say whitespace, then a picklist spelling) chains them in order.
  - A failed row with `cleaned` set gets the stage checks again (no ID, expert with no email). If it still fails them it stays `failed`.
  - Checked against the default files (seed 42), and also seeds 7 and 2024, without the database: every value defect of the listed kinds has an issue on its row and column, no clean row has one, and no issue lands on a cell with no defect. Every certain fix gives back the ground truth's clean value, except `created_at` with no zone, which is read as UTC by decision.
  - Also run on the dev database after re-staging those files: same result, and a second run gave identical statuses and issues.
  - Not read: full ISO dates in the ` | ` and `, ` employment styles (the date's hyphen reads as the range). The generated data never writes them that way.
  - A rate in another currency suggests only the amount, not a converted value.
  - All employment defects in the generated files give only a month or a year, so their fixes are all guesses. The `O` → `0` phone fix is often the wrong digit; it stays a guess.

**Manual test steps**

1. Setup: Postgres running, `.env` set, migrations applied. Run `npm run legacy:generate` (default sizes), then `npm run legacy:stage`.
2. `npm run legacy:analyse -- --dry-run`: prints, for each of client, expert and project, the rows, the counts by status and by issue type, then "Dry run: nothing was saved." `SELECT status, count(*) FROM import_rows GROUP BY 1;` still shows only `staged` and `failed`.
3. `npm run legacy:analyse`: client 199 rows (clean 123, needs_fix 76), expert 5159 (clean 2125, needs_fix 3034), project 496 (clean 360, needs_fix 136). Failed rows are not picked.
4. Certain fixes, on `needs_fix` rows: an expert with `hourly_rate` like `$450` or `60,000 yen` has a `rate_format` issue with `cleaned` `450.00` / `60000` and `certain: true`. A `terms_signed_date` like `4 Mar 2019` or `25/03/2019` has `date_format`, certain. A `created_at` with `EST` or `-05:00` has `created_at_zone_name` / `created_at_offset` with the UTC time; one with no zone has `created_at_no_zone`, certain. A country `U.K.` has `picklist_spelling` → `United Kingdom`. A name like `JosÃ©` has `garbled_text` → `José`. A value with extra spaces has `whitespace`.
5. Guesses: a slash date like `03/04/2019` has `date_ambiguous`, `certain: false`, month first only for United States and Canada. An email with `@@` or ` at ` has `email_invalid` with the fixed email, not certain. A phone with a letter O or pasted twice has `phone_invalid` with a fix, not certain. Employment in another style has `employment_format` with the standard text, not certain when a date gives only a month or a year.
6. No fix: a blank expert phone or rate, or a blank contact email, has `required_blank` with `cleaned` null. `31/02/2018` has `date_impossible`. A sector spelling not on the map has `picklist_unknown`.
7. Each clean row's `issues` is `[]`. Compare against `ground-truth.json`: every defect of type date, time zone, email, phone, rate, employment, garbled, whitespace or drifted picklist on a row that isn't failed has an issue on that line and column.
8. Run `npm run legacy:analyse` again: the same counts, and `issues` and `status` are unchanged on every row (`attempts` goes up by 1).
9. Failed row retried: pick a failed `reject_no_id` row, set `cleaned` to its `raw` with an ID added, and run `npm run legacy:analyse -- --entity expert`: that row is now `clean` or `needs_fix`. Set `cleaned` with no email instead: it stays `failed` with `stage_expert_no_email`.
10. Errors: `-- --entity robot` and `-- --bogus` each print a clear message and exit 1.
