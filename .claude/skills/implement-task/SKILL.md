---
name: implement-task
description: Build one task from docs/tasks/ (e.g. /implement-task TASK-004). Starts only when the task has no open questions and every dependency is Done. Marks it In Progress, builds bottom-up through the layers, runs lint, typecheck and tests, offers to have the task-tester agent write and run tests, then marks it QA with manual test steps.
disable-model-invocation: true
---

# Implement task

Build exactly what one task in `docs/tasks/` says, then hand it over for manual testing.

The input is an optional task ID, such as `TASK-004`. The task is always confirmed with the user in step 0.

## Rules

- **Build only what the task says.** The task, the docs it links and `architecture.md` are the spec. Nothing extra, no "while I'm here" changes.
- **Zero assumptions.** If the task doesn't match the code or the docs, or the How leaves something open, stop. Don't guess in code: a wrong guess is harder to find later than a gap is now.
- **Report, don't force.** Lint, typecheck and test failures are reported to the user, not fixed in a loop.
- **Keep the status true.** The task file and `docs/tasks/README.md` always show the same status.
- **Done tasks live in `docs/tasks/done/`.** When checking dependencies or reading a task, look there too.

## Steps

0. **Ask before starting.** Use AskUserQuestion, and do nothing else (no reads beyond `docs/tasks/README.md`, no edits, no git commands) until the user has answered every question:
   1. **Which task?** Always ask, even when a task ID was given. List the To do tasks from `docs/tasks/README.md` as options, with the given ID (if any) first.
   2. **Branch:** "Create a new branch, or stay on the current one (`<current branch>`)?"
   3. If new branch:
      - **Prefix:** `feature/`, `fix/`, `refactor/` or `chore/`.
      - **Base branch:** which branch to create it from (offer `main` and the current branch; the user can type another).
      - **Name:** propose a name from the task, e.g. `<prefix>TASK-004` and `<prefix>TASK-004-<short-slug-of-title>`; the user can type their own.

   If an answer is unclear, ask again. Don't pick a default for the user.

1. **Check the task is ready.** Read the task and `docs/tasks/README.md`. Only start if all of these are true:
   - the status is **To do** (or **In Progress**, if the user says to resume)
   - **Open questions** is "None"
   - every task in **Depends on** has status **QA** or **Done** (a dependency in QA is built and waiting on manual testing, which is enough to build on)

   If any check fails, stop and tell the user which one and why. Suggest `/groom-task <ID>` for open questions, and name the dependencies that aren't in QA or Done. Change nothing.

2. **Read the context.** The task's Sources (PRDs, TDRs), `docs/engineering/architecture.md`, `docs/engineering/database.md`, and the existing code the How names. Follow the patterns the code already uses (naming, error classes, logging, folder layout).

3. **Set up the branch.** If the user chose a new branch: run `git status`. If there are uncommitted changes, stop and tell the user; don't switch, stash or commit. Otherwise check out the base branch, pull it, and create the new branch from it. If the user chose to stay, do nothing here.

4. **Mark it In Progress.** Set **Status: In Progress** in the task file and in its row in `docs/tasks/README.md`.

5. **Build bottom-up.** Each layer only calls the one below it, so build from the bottom so each layer has what it needs:
   1. Prisma schema and migration (only if the task changes the database)
   2. repository: the only layer that uses Prisma
   3. service: business rules, named errors, transactions
   4. Zod schema
   5. controller: HTTP in and out only
   6. route: auth, role check, then Zod, then the controller
   7. wiring: register the router, or the job that calls the service

   Skip the layers the task doesn't touch. Follow the TDRs as you go (for example soft delete, logging).

   **If you find drift** (a table, column, file or rule that isn't what the task or docs say, or a step the task doesn't cover), stop building. Keep the status **In Progress**, add the drift to the task's **Open questions**, tell the user what you found with file and line, and suggest `/groom-task <ID>`. Don't work around it.

   **Update the API file.** When the build is done, always check whether `docs/api/openapi.json` needs a change. It is the frontend's reference for the **whole** API, not just this task:
   - Add or change every endpoint the task adds, changes or removes: path, method, auth, roles, request body, query and path params, each response with an example, and every error case (reuse `components.responses`).
   - Then compare the file against all routes in `src/routes/` and the Zod schemas. Fix any endpoint that is missing, stale or wrong, even if another task made it.
   - Make sure the file is still valid JSON (`node -e "JSON.parse(require('fs').readFileSync('docs/api/openapi.json','utf8'))"`).
   - If nothing changed, say so in the QA section.

6. **Run the checks.** Run the project's lint, typecheck and test scripts from `package.json` (for example `npm run lint`, `npm run typecheck`, `npm test`). If a script doesn't exist, say so; don't invent a command. Report each result: pass, or the failures with file and line. Don't fix failures on your own.

7. **Offer tests.** Ask the user with AskUserQuestion: "Write and run tests for <ID> now?" (options: yes, launch the task-tester agent; no, skip). If yes, launch the `task-tester` agent with the task ID and the list of files you changed, and wait for its report.

8. **Decide on QA.** If every check passed (and the tests, if run), go to step 9. If anything failed, show the failures and ask the user: mark it QA anyway, or keep it In Progress.

9. **Mark it QA.** Set **Status: QA** in the task file and the README row. Add a `## QA` section to the end of the task:

   ```markdown
   ## QA

   - **Built:** <files added or changed, one per line>
   - **Checks:** lint <pass/fail>, typecheck <pass/fail>, tests <pass/fail/not run>
   - **Tests written:** <test files from task-tester, or "None">
   - **API file:** <endpoints added/changed in `docs/api/openapi.json`, or "No change">

   **Manual test steps**

   1. <Setup: user/role to log in as, data that must exist>
   2. <Request or action, e.g. `POST /projects` as a non-owner PM with body …>
   3. <Expected result, e.g. 403 with message "…">
   ```

   Write one manual check for every **Done when** item, plus the error and role cases the task describes.

10. **Tell the user** in two or three lines: what was built, the check results, and that the task is in QA for manual testing. Moving it to **Done** after manual testing is up to them.

11. **Mark it Done, only when the user says so.** Set **Status: Done** in the task file and its README row, then `git mv` the file to `docs/tasks/done/`. In the moved file, add one `../` to every relative link (`../engineering/` becomes `../../engineering/`). In `docs/tasks/README.md`, point the row's link at `done/TASK-XXX-short-name.md`. Never remove the row.
