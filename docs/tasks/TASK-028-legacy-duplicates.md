# TASK-028: Plant duplicate people and company name variants

- **Status:** QA
- **Depends on:** TASK-027
- **Sources:** [PRD 03](../prd/03-experts-clients-projects.md), [database.md](../engineering/database.md)

## What

The generator adds duplicate experts and different names for the same company to the clean data. `ground-truth.json` says which rows and names are really the same.

## Why

Finding records that are the same is the hardest part of the import. Missed company matches also matter for the restricted company check, which compares company IDs (database.md). Without a ground truth, nobody can measure how many matches the import gets right.

## How

- Runs as a step after the clean data is built and before the files are written. It uses the same seed.
- **Duplicate experts:** about 8% extra rows in `experts.csv`, each with its own old CRM ID. Kinds:
  - exact copy (everything except the ID and the time it was created)
  - name variant (short form, initial, missing accent)
  - typo in the name
  - first and last name swapped
  - same person with a different email
  - same email in a different case
- **Company names:** some mentions in the employment text and in project restrictions use another name for the company: legal, brand, abbreviation, misspelling, or the old name after a rebrand.
- **`ground-truth.json`:**
  - each person lists all their expert row IDs
  - each client lists its one client row ID
  - each company lists its main name and every other name used in the files
  - each planted duplicate or name variant is an entry in `defects`: file, row ID, line number and type
- **Done when:**
  - `experts.csv` has about 5,400 rows with the default sizes, and the ground truth still lists 5,000 people.
  - Every expert row belongs to exactly one person, and every client row to exactly one client.
  - Every kind above appears at least once with the default sizes.
  - The same seed still gives identical files.

## Decisions

- Realistic mess level: about 8% extra expert rows.
- Clients are not duplicated: one row per client. This was built first, then taken out.
- Exact duplicates still get their own old CRM ID.
- The import will take companies from the employment text and add the ones that are missing. A plain name check would treat "VW" and "Volkswagen Group" as two companies, so the ground truth lists the names that belong together. How to match them is left to the import PRD.
- No calls for now (TASK-027), so nothing in the files points at an expert row.

## Open questions

- None

## QA

- **Built:**
  - `scripts/legacy/generator/services/duplicates.ts` (the new step), `scripts/legacy/generator/helpers/name-variants.ts` (typos, company name variants), `scripts/legacy/generator/constants/names.ts` (short names)
  - `scripts/legacy/generator/generate.ts` (runs the step), `scripts/legacy/generator/services/ground-truth.ts` (line numbers and companies in the ground truth)
  - `scripts/legacy/generator/services/clean-data.ts`, `scripts/legacy/generator/helpers/people.ts` (first and last names kept apart, helpers shared)
  - `src/types/legacy.types.ts`
- **Checks:** lint pass, typecheck pass, tests pass (existing 228)
- **Tests written:** None (skipped)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - Default sizes give 5,400 expert rows (50 of each duplicate kind) and 200 client rows. A name variant is one of three kinds: `duplicate_short_name`, `duplicate_initial` or `duplicate_missing_accent`.
  - Each duplicate changes one thing only: the name or the email. Phone, bio and the rest are the same on both rows, except the ID and `created_at`. A person has at most two rows.
  - Duplicate rows are at the end of their file, with the next free IDs, as if they were entered later.
  - 12% of company mentions use another name. A copied expert row repeats the variants of the first row, and they are listed for both rows.
  - Already checked locally: every Done when item, that no email is shared by two people, that every company name belongs to one company, that every line number is right, and that the clean data from TASK-027 is unchanged underneath.

**Manual test steps**

1. Setup: `npm install`. No database or `.env` is needed.
2. Run `npm run legacy:generate`. It prints 5400 experts, 200 clients and 500 projects.
3. In `legacy-data/ground-truth.json`, `people` has 5,000 entries and `clients` has 200: `node -e "const t=JSON.parse(require('fs').readFileSync('legacy-data/ground-truth.json','utf8'));console.log(t.people.length,t.clients.length)"`.
4. Every kind is there: `node -e "const t=JSON.parse(require('fs').readFileSync('legacy-data/ground-truth.json','utf8'));const n={};for(const d of t.defects){const k=d.file+' '+d.type;n[k]=(n[k]??0)+1}console.table(n)"`. It lists 8 `duplicate_` kinds for experts, and 5 `company_` kinds for both experts and projects.
5. Pick a person with two `rowIds` and find both rows in `experts.csv`: they are clearly the same person, and apart from the ID and `created_at`, differ only as their entries in `defects` say (since TASK-029, either row can also have bad values).
6. Every row belongs to one person: `node -e "const t=JSON.parse(require('fs').readFileSync('legacy-data/ground-truth.json','utf8'));const ids=t.people.flatMap(p=>p.rowIds);console.log(ids.length,new Set(ids).size)"` prints 5392 twice: 5,400 rows, less the 8 that lose their ID in TASK-029. The same with `t.clients` prints 199 twice (200 rows, less 1).
7. Pick any entry in `defects` and go to its `line` in the file: the row has that `rowId` (null if the row lost its ID in TASK-029).
8. Look at `companies`: each has its main name and the other names used, such as Volkswagen Group with VW and Volkswagen AG.
9. Run `npm run legacy:generate -- --out /tmp/legacy-b`, then `diff -r legacy-data /tmp/legacy-b`: no differences.
