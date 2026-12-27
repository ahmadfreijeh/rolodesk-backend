# TASK-030: Add owner emails to projects and plant close variants

- **Status:** To do
- **Depends on:** TASK-029
- **Sources:** [PRD 06](../prd/06-legacy-import.md), [TASK-027](TASK-027-legacy-clean-data.md)

## What

`projects.csv` gets an `owner_email` column. Some rows use a close variant of the owner's email, and `ground-truth.json` lists each one.

## Why

The import finds the owning PM by email, not by name (PRD 06). Today the file only has the owner's name, so the PM can't be matched, and there is no way to test the close-email rule.

## How

- **Clean data** (`scripts/legacy/services/clean-data.ts`): each owner gets one email, made from their name on an `example` domain, like every other email in the files. The same owner always has the same email.
- **Column:** `owner_email` goes right after `owner` in `projects.csv`.
- **Close variants** (a new kind in the bad values step, rate in `scripts/legacy/constants/damage.ts`, about 5% of project rows):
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
