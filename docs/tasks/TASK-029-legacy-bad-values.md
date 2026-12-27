# TASK-029: Plant bad values, broken references and rows to reject

- **Status:** QA
- **Depends on:** TASK-028
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md)

## What

The generator damages values and references in the three CSV files the way an old CRM would, and lists every defect in `ground-truth.json`.

## Why

The import has to fix, flag or reject bad rows. With every defect listed, each of those can be checked against a known answer.

## How

- Runs after the duplicates step (TASK-028), with the same seed. Encoding and quoting damage comes last, when the rows are written as text.
- Each kind hits about 2 to 10% of the rows it applies to, unless noted. The rates are constants in one place.

  | Kind | Examples |
  |---|---|
  | Dates | mixed formats (`03/04/2019`, `4 Mar 2019`, `2019-03-04`), impossible dates (`31/02/2018`) |
  | Time zones | `created_at` in an office's local time: with an offset (`2019-03-04T09:30:00-05:00`), with a zone name (`2019-03-04 09:30:00 EST`), or with none (`2019-03-04 09:30:00`) |
  | Emails and phones | missing or invalid |
  | Rates | the expert's own currency as a symbol, code or word (`$450`, `€450`, `450 GBP`, `60,000 yen`, `KD 45.500`), `4.5k`, blank |
  | Employment text | different separators, orders and date styles, all in one column |
  | Text | garbled encoding (`JosÃ©`), stray whitespace |
  | Quoting | an unclosed or unescaped quote (only a few rows, because one can break the rows after it) |
  | Broken references | a project whose client is missing |
  | Drifted picklists | `UK`, `U.K.`, `United Kingdom`; `Open`, `active`, `1`. Applies to country, sector, status and client type |
  | Rows to reject | experts with no email, and a few rows with no ID (11 in total) |
  | Missing names | an expert with an email but no name. Kept, not rejected |

- **Drifted picklists** get a code comment saying why: over ten years many people typed the data by hand, so the same value is spelled in many ways.
- **`ground-truth.json`:** one entry in `defects` for every planted defect: file, row ID (null if the row has none), line number and type. It also has the column and the clean value when there is one. Rows to reject are marked as such. A row can have more than one defect.
- Line numbers are those of the final files, so they are set after all rows are in place.
- **Done when:**
  - Every kind above appears at least once with the default sizes.
  - Every entry in `defects` points at a real line in its file, and that line has the defect.
  - Every row that differs from the clean data has an entry.
  - Every expert row with no email and every row with no ID is marked to reject, and no other row is.
  - The same seed still gives identical files.

## Decisions

- Realistic mess level: 2 to 10% per kind.
- An expert with no email is rejected, because nobody can reach them to check their data. An expert with an email but no name is kept: they can be asked by email later. This replaces the first plan of about 20 rows to reject.
- The only extra kind beyond the original list is drifted picklists, to keep it small. Test rows, merged or deleted leftovers, and data in the wrong column are left out.
- No calls for now (TASK-027), so follow-up calls and calls with a missing expert or project are left out.
- Files stay UTF-8. Garbled text is planted in single values, not by saving a whole file in another encoding.
- Mixed time zones are planted in `created_at`, a column added to all three files for this. Calls, which held the only times before, are left out.
- Messy rates use every currency in the data, not only dollars.
- No rows with the wrong number of columns. This was built first, then taken out.

## Open questions

- None

## QA

- **Built:**
  - `scripts/legacy/generator/services/bad-values.ts` (the new step), `scripts/legacy/generator/constants/damage.ts` (all rates in one place), `scripts/legacy/generator/helpers/value-damage.ts` (how each value is damaged), `scripts/legacy/generator/constants/spellings.ts` (drifted picklists, currency styles)
  - `scripts/legacy/generator/helpers/csv.ts` (writes damaged lines), `scripts/legacy/generator/generate.ts` (runs the step), `scripts/legacy/generator/services/ground-truth.ts` (full defect entries)
  - `scripts/legacy/generator/helpers/times.ts`, `scripts/legacy/generator/constants/offices.ts`, `scripts/legacy/generator/constants/dates.ts` (created times and time zones)
  - `scripts/legacy/generator/services/duplicates.ts` (its defects now have a column and clean value too)
  - `src/types/legacy.types.ts`
- **Checks:** lint pass, typecheck pass, tests pass (existing 228)
- **Tests written:** None (skipped)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - 240 rows are marked `reject: true` with seed 42: 229 experts with no email and 11 rows with no ID. The number changes with the seed.
  - An invalid email isn't rejected, and neither is a client contact with no email. The rule covers only experts with no email at all.
  - A rejected expert row can be one of two rows for the same person. The other row may still be fine.
  - 6 more rows have broken quoting (`unclosed_quote`, `unescaped_quote`). They are not marked to reject, but a strict CSV reader fails on them.
  - A value is damaged at most once. The exception is a company name variant, which stays in the text when the employment history is written in another style.
  - Exact duplicates and the rows they copy get no bad values, so they stay exact.
  - A row that lost its ID has `rowId: null` on all its defects and is left out of `people` and `clients`. Its old ID is the clean value. A client that projects point at never loses its ID.
  - Office times follow summer time. A `time_zone_none` value can't be read back to UTC from the file alone; `cleanValue` has the answer.
  - Dates with slashes are month first for the United States and Canada, and day first for everyone else.
  - For a `company_` defect, the clean value is the company's main name, not the whole cell.
  - Damaged contact names in `clients.csv` or `projects.csv` can stop a project's main contact from matching by name.
  - Already checked locally on several seeds and sizes, against the files from before this step: every changed row has an entry, every entry is on the right line with the right clean value, and only the planted projects have a missing client.

**Manual test steps**

1. Setup: `npm install`. No database or `.env` is needed.
2. Run `npm run legacy:generate`. It prints 5400 experts, 200 clients and 500 projects.
3. Count every kind: `node -e "const t=JSON.parse(require('fs').readFileSync('legacy-data/ground-truth.json','utf8'));const n={};for(const d of t.defects){const k=d.file+' '+d.type;n[k]=(n[k]??0)+1}console.table(n)"`. Every kind in the table above appears.
4. Count the rows to reject: `node -e "const t=JSON.parse(require('fs').readFileSync('legacy-data/ground-truth.json','utf8'));console.log(new Set(t.defects.filter(d=>d.reject).map(d=>d.file+d.line)).size)"` prints 240.
5. Pick a few entries of different types in `defects` and go to their `line` in the file: the `column` holds a bad value, and `cleanValue` is what it was before.
6. Rates: look at entries of type `rate_symbol`, `rate_code` and `rate_word`. They use many currencies, not only dollars.
7. Broken reference: pick a `missing_client` entry. The project's `client_id` isn't in `clients.csv`, and `cleanValue` is.
8. Every `missing_email` entry in `experts.csv` has `reject: true`, and every `missing_name` entry has `reject: false`.
9. Find a `reject_no_id` entry: its `rowId` is null, and the line starts with a comma.
10. Run `npm run legacy:generate -- --out /tmp/legacy-b`, then `diff -r legacy-data /tmp/legacy-b`: no differences.
