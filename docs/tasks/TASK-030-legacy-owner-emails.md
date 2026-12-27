# TASK-030: Add owner emails to projects and plant close variants

- **Status:** QA
- **Depends on:** TASK-029
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [TASK-027](TASK-027-legacy-clean-data.md)

## What

`projects.csv` gets an `owner_email` column. Some rows use a close variant of the owner's email, and `ground-truth.json` lists each one.

## Why

The import finds the owning PM by email, not by name (PRD 06). Today the file only has the owner's name, so the PM can't be matched, and there is no way to test the close-email rule.

## How

- **Clean data** (`scripts/legacy/generator/services/clean-data.ts`): each owner gets one email, made from their name on an `example` domain, like every other email in the files. The same owner always has the same email.
- **Column:** `owner_email` goes right after `owner` in `projects.csv`.
- **Close variants** (a new kind in the bad values step, rate in `scripts/legacy/generator/constants/damage.ts`, about 5% of project rows):
  - `owner_email_case`: the same email in another case (`Phoebe.Deckow@example.com`)
  - `owner_email_typo`: one letter changed, missing or swapped
  - `owner_email_domain`: the same name on another `example` domain
- **`ground-truth.json`:**
  - a new `owners` list: each owner's name, email and the project row IDs they own
  - one entry in `defects` per variant: file, row ID, line, type, column `owner_email`, and the owner's real email as the clean value
- Types go in `src/types/legacy.types.ts`. Only the seeded faker, no `Math.random()` or dates from today (CLAUDE.md).
- **Done when:**
  - Every row in `projects.csv` has an `owner_email`, and every owner name has exactly one real email in `owners`.
  - All three variant kinds appear at least once with the default sizes, and each has a `defects` entry on the right line.
  - The same seed still gives identical files.
  - `npm run lint` and `npm run typecheck` pass.

## Decisions

- PMs are matched by email. The name stays in the file, because a new PM user needs it.
- Close variants are planted, so the import's "close email" rule can be tested.

## Open questions

- None

## QA

- **Built:**
  - `scripts/legacy/generator/services/clean-data.ts` (each owner gets an email, owners returned for the ground truth)
  - `scripts/legacy/generator/helpers/value-damage.ts` (`closeEmail`: case, typo, domain)
  - `scripts/legacy/generator/services/bad-values.ts` (the three `owner_email_` kinds)
  - `scripts/legacy/generator/constants/damage.ts` (`ownerEmail` rate), `scripts/legacy/generator/constants/columns.ts` (`owner_email` after `owner`)
  - `scripts/legacy/generator/services/duplicates.ts`, `scripts/legacy/generator/services/ground-truth.ts` (`owners` in the ground truth)
  - `src/types/legacy.types.ts` (`owner_email`, `LegacyTruthOwner`)
- **Checks:** lint pass, typecheck pass, tests pass (existing 227)
- **Tests written:** None (skipped)
- **API file:** No change (no routes added or changed)
- **Notes:**
  - Owner emails are made from the name with no random draws, so the clean data is otherwise unchanged. The damage steps take extra random draws for the new kinds, so the messy files for seed 42 differ from before this task (experts.csv too).
  - Seed 42 gives 12 owners and 27 close variants: 9 case, 14 typo, 4 domain (5.4% of projects).
  - The ground truth lists only owners with at least one project. Their `rowIds` leave out projects that lost their ID.
  - A variant is never planted if it equals another owner's real email.
  - A case variant is either each part capitalised (`Phoebe.Deckow@example.com`) or all capitals.

**Manual test steps**

1. Setup: `npm install`. No database or `.env` is needed.
2. Run `npm run legacy:generate`. The header of `legacy-data/projects.csv` has `owner_email` right after `owner`, and every row has a value in it.
3. Owners: `node -e "const t=require('./legacy-data/ground-truth.json');console.table(t.owners.map(o=>({name:o.name,email:o.email,projects:o.rowIds.length})))"`. Each name has one email, and no email repeats.
4. Variants: `node -e "const t=require('./legacy-data/ground-truth.json');const n={};for(const d of t.defects.filter(d=>d.type.startsWith('owner_email')))n[d.type]=(n[d.type]??0)+1;console.log(n)"` lists `owner_email_case`, `owner_email_typo` and `owner_email_domain`.
5. Pick a few of those entries and go to their `line` in `projects.csv`: the `owner_email` is a close variant of `cleanValue`, and `cleanValue` is that owner's email in `owners`.
6. Pick a project row with no `owner_email_` defect: its `owner_email` is the email `owners` lists for its owner.
7. Run `npm run legacy:generate -- --out /tmp/legacy-b`, then `diff -r legacy-data /tmp/legacy-b`: no differences.
8. Run `npm run legacy:generate -- --experts 50 --clients 5 --projects 10 --out /tmp/legacy-small`: it works, and `owners` lists only owners with projects.
9. Run `npm run lint` and `npm run typecheck`: both pass.
