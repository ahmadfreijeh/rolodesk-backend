---
name: review-branch
description: Review every changed line on the current branch against the base branch, for Node.js and Express standards, the documented architecture and patterns, abstraction leakage, naming and module isolation. Works from the actual branch diff, which may cover several tasks or tasks that depend on each other. Asks the user instead of assuming, then fixes only the findings they approve.
disable-model-invocation: true
---

# Review branch

Review what this branch actually changes, line by line, before it goes to a PR.

## Rules

- **The diff is the scope.** Review the real changes between the branch and its base, not what a task says was done. A branch can hold several tasks, or tasks that build on each other, so don't review one task in isolation.
- **Zero assumptions.** A finding needs a source: a doc in `docs/`, the existing code's pattern, or a widely accepted Node.js / Express standard you can name. If the docs are silent and the code could reasonably go either way, it's a question for the user, not a finding.
- **Line by line.** Read every changed hunk in full, with enough of the surrounding file to understand it. Don't skim, and don't sample.
- **Fix only what the user approves.** Nothing is changed before they say which findings to fix.
- **Keep it short.** One line per finding, plain words.

## Steps

1. **Get the branch changes.**
   - Find the base branch: `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` (or ask, if there's no GitHub remote).
   - `git fetch`, then `git diff <base>...HEAD` and `git log <base>..HEAD --oneline`. Also check `git status` for uncommitted changes and ask whether to include them.
   - List the changed files.

2. **Find the tasks involved.** From changed `docs/tasks/` files, commit messages and the code itself, list which tasks the branch covers and how they depend on each other. Note changes that no task covers.

3. **Read the standards.** `docs/engineering/architecture.md`, `docs/engineering/database.md`, every TDR, and the tasks found in step 2. Look at existing code outside the diff for the patterns already in use (naming, errors, logging, folder layout).

4. **Review every changed line** for:
   - **Architecture and layers:** route → Zod validation → controller → service → repository, each calling only the one below. Routes attach auth, the role check and Zod, in that order. Controllers only translate HTTP. Services hold the business rules, named errors and transactions. Only repositories use Prisma. The daily job calls services directly. Types and interfaces live only in `src/types/<domain>.types.ts`, never inline in other files. Plus every rule in the TDRs (soft delete, logging, JWT auth and the rest).
   - **Abstraction leakage:** Express `req`/`res`, HTTP status codes or headers inside services or repositories; Prisma clients, types or errors above the repository layer; database shapes returned straight to the API where the docs say otherwise; business rules in controllers or routes.
   - **Node.js and Express standards:** async errors reach the error handler; no blocking sync calls on the request path; correct status codes; all input checked by Zod; no secrets or config hard-coded; no unhandled promises; no sensitive data in logs or responses.
   - **Naming:** matches the existing code and docs (files, functions, tables, columns, errors); names say what the thing does.
   - **Isolated modules:** a module uses another module only through its service, never its repository or internals; no circular imports; nothing shared that belongs to one module.
   - **Task fit:** the code does what each task's What / How says, and nothing beyond it.
   - **Correctness:** bugs, missed edge cases, missing transactions, races.

5. **Show the findings** in the chat:

   | # | File:line | Kind | Problem | Source | Suggested fix |
   |---|---|---|---|---|---|

   "Source" is the doc link, the existing pattern (file:line), or the named standard. Follow with the open questions: places where the docs don't decide and you need the user's call.

6. **Ask the user.** Use AskUserQuestion with multiple-choice options (up to 4 questions per round, as many rounds as needed). Ask the open questions first, since their answers can add or remove findings. Then ask which findings to fix (multiSelect, grouped if there are many). Each question must stand on its own: name the finding by # and file:line.

   If an answer settles a rule the docs don't cover yet, say so and suggest recording it (for example with `/groom-task` or a TDR); don't edit the docs here.

7. **Fix the approved findings only.** Keep each fix to what the finding describes. Then run the lint, typecheck and test scripts from `package.json` and report the results. Don't commit.

8. **Tell the user** in two or three lines: findings found, fixed and skipped, open questions left, and the check results.
