# TASK-032: Analyse staged rows: values and picklists

- **Status:** To do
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

## Open questions

- None
