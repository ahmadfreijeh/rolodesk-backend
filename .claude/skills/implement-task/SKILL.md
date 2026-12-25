---
name: implement-task
description: Build one task from docs/tasks/ (e.g. /implement-task TASK-004). Starts only when the task has no open questions and every dependency is Done. Marks it In Progress, builds bottom-up through the layers, runs lint, typecheck and tests, offers to have the task-tester agent write and run tests, then marks it QA with manual test steps.
disable-model-invocation: true
---

# Implement task

Build exactly what one task in `docs/tasks/` says, then hand it over for manual testing.

The input is one task ID, such as `TASK-004`. If none is given, ask which task (list the To do tasks from `docs/tasks/README.md`).

## Rules

- **Build only what the task says.** The task, the docs it links and `architecture.md` are the spec. Nothing extra, no "while I'm here" changes.
- **Zero assumptions.** If the task doesn't match the code or the docs, or the How leaves something open, stop. Don't guess in code: a wrong guess is harder to find later than a gap is now.
- **Report, don't force.** Lint, typecheck and test failures are reported to the user, not fixed in a loop.
- **Keep the status true.** The task file and `docs/tasks/README.md` always show the same status.

## Steps

1. **Check the task is ready.** Read the task and `docs/tasks/README.md`. Only start if all of these are true:
   - the status is **To do** (or **In Progress**, if the user says to resume)
   - **Open questions** is "None"
   - every task in **Depends on** has status **Done**

   If any check fails, stop and tell the user which one and why. Suggest `/groom-task <ID>` for open questions, and name the dependencies that aren't Done. Change nothing.

2. **Read the context.** The task's Sources (PRDs, TDRs), `docs/engineering/architecture.md`, `docs/engineering/database.md`, and the existing code the How names. Follow the patterns the code already uses (naming, error classes, logging, folder layout).

3. **Mark it In Progress.** Set **Status: In Progress** in the task file and in its row in `docs/tasks/README.md`.

4. **Build bottom-up.** Each layer only calls the one below it, so build from the bottom so each layer has what it needs:
   1. Prisma schema and migration (only if the task changes the database)
   2. repository: the only layer that uses Prisma
   3. service: business rules, named errors, transactions
   4. Zod schema
   5. controller: HTTP in and out only
   6. route: auth, role check, then Zod, then the controller
   7. wiring: register the router, or the job that calls the service

   Skip the layers the task doesn't touch. Follow the TDRs as you go (for example soft delete, logging).

   **If you find drift** (a table, column, file or rule that isn't what the task or docs say, or a step the task doesn't cover), stop building. Keep the status **In Progress**, add the drift to the task's **Open questions**, tell the user what you found with file and line, and suggest `/groom-task <ID>`. Don't work around it.

5. **Run the checks.** Run the project's lint, typecheck and test scripts from `package.json` (for example `npm run lint`, `npm run typecheck`, `npm test`). If a script doesn't exist, say so; don't invent a command. Report each result: pass, or the failures with file and line. Don't fix failures on your own.

6. **Offer tests.** Ask the user with AskUserQuestion: "Write and run tests for <ID> now?" (options: yes, launch the task-tester agent; no, skip). If yes, launch the `task-tester` agent with the task ID and the list of files you changed, and wait for its report.

7. **Decide on QA.** If every check passed (and the tests, if run), go to step 8. If anything failed, show the failures and ask the user: mark it QA anyway, or keep it In Progress.

8. **Mark it QA.** Set **Status: QA** in the task file and the README row. Add a `## QA` section to the end of the task:

   ```markdown
   ## QA

   - **Built:** <files added or changed, one per line>
   - **Checks:** lint <pass/fail>, typecheck <pass/fail>, tests <pass/fail/not run>
   - **Tests written:** <test files from task-tester, or "None">

   **Manual test steps**

   1. <Setup: user/role to log in as, data that must exist>
   2. <Request or action, e.g. `POST /projects` as a non-owner PM with body …>
   3. <Expected result, e.g. 403 with message "…">
   ```

   Write one manual check for every **Done when** item, plus the error and role cases the task describes.

9. **Tell the user** in two or three lines: what was built, the check results, and that the task is in QA for manual testing. Moving it to **Done** after manual testing is up to them.
