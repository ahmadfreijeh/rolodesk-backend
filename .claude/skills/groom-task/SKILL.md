---
name: groom-task
description: Groom one stale task in docs/tasks/ (e.g. /groom-task TASK-004). Analyses the current code and what the task would impact, flags every drift between the task and the code, PRDs, TDRs, architecture, database and its prerequisites, asks the user about each one, then rewrites the task (splitting it if needed) and fixes any doc that turned out to be wrong.
disable-model-invocation: true
---

# Groom task

Bring one task in `docs/tasks/` back in line with reality: the code as it is now, the current docs, and the other tasks. Tasks go stale because the code, the docs or the plan moved on after they were written. A stale task gets built wrong, so every gap counts.

The input is one task ID, such as `TASK-004`. If none is given, or it doesn't exist, ask which task (list the To do and Blocked ones from `docs/tasks/README.md`).

## Rules

- **Zero assumptions.** Every drift is a question for the user, not a fix you choose. Report what you found with the exact file and line; never guess which side is right.
- **Flag everything.** Small drifts (a renamed column, a changed status code, a new role) are the ones that break a build later. List them all, even if they seem obvious.
- **Code is evidence, not truth.** The code may be ahead of the docs, behind them, or wrong. Never edit code in this skill. If the code needs fixing, that becomes a note or a new task.
- **One problem per task.** If the task now covers more than one problem, propose a split.
- **Keep it short.** Plain words and bullets, in the same tone as the other docs.

## Steps

1. **Read the task and its context.**
   - the task file, and `docs/tasks/README.md`
   - every task it depends on, and every task that depends on it (Done tasks are in `docs/tasks/done/`)
   - the PRD(s) and TDR(s) in its Sources, plus any others that cover the same area
   - `docs/engineering/architecture.md` and `docs/engineering/database.md`

2. **Analyse the code.** Find what exists today for this task's area: routes, Zod schemas, controllers, services, repositories, the Prisma schema and migrations, jobs and tests. Search by the names in the task (endpoints, tables, columns, services) and by the feature's words, since names may have changed. Note:
   - **Current logic:** what is already built, partly built, or built differently from the task.
   - **Impact:** which files and modules the task would change or add, what else calls or relies on them, and which other tasks or features the change would touch.

   If there is no code for this area yet, say so and check the rest anyway.

3. **List every drift.** Compare the task against each source:
   - **Code:** already done or partly done; different names, fields, endpoints or layers; logic the task doesn't account for; code that breaks a rule in the task.
   - **PRDs:** requirements added, changed or removed since the task was written; behaviour the task gets wrong or leaves out.
   - **TDRs, architecture, database:** decisions changed; tables, columns or rules the task names that are different or gone; layers used against `architecture.md`.
   - **Prerequisites:** dependencies that are missing, not done yet, done in a different way, or no longer needed; things the task needs that no task or code provides.
   - **Other tasks:** overlap, duplicates, or conflicts with another task.
   - **The task itself:** more than one problem, vague How, a "Done when" that can't be checked, open questions now answered by the docs or code.

4. **Show the drift report** in the chat, before asking anything:

   | # | Kind | Task says | Reality (with file:line or doc link) | Impact |
   |---|---|---|---|---|

   Then a short "Impact" list: the files and modules the task would touch, and any other task affected.

5. **Ask the user.** Use AskUserQuestion with multiple-choice options (up to 4 questions per round, as many rounds as needed). Each question must stand on its own: say which drift it is (by #), what the task says and what you found. Put your recommended option first. For each drift, the usual choices are:
   - update the task to match the code or doc
   - keep the task, and fix the doc (PRD, TDR, architecture, database)
   - keep the task, and the code needs changing (note it in How, or create a new task)
   - out of scope or no longer needed

   Also ask, when it applies:
   - whether to split the task, and how
   - whether to mark it **Done** if the code already does all of it

   Keep asking until every drift is answered or the user skips it. Don't change any file yet.

6. **Fix the docs that turned out wrong**, only where the user chose that:
   - **PRD:** change the requirement text in place. Keep its structure.
   - **TDR:** edit in place. Rewrite Decision, Why and Alternatives to the new choice, set the Date to today, and add a bullet to its `## Changed` section (create it at the end if missing): `- YYYY-MM-DD: <what changed> — <why, from the user's answer>`. Update its row in `docs/engineering/tdr/README.md`.
   - **`architecture.md` / `database.md`:** update the text, tables and Mermaid diagrams the change touches.
   - Then search `docs/` for anything else that states the old version (other tasks included) and fix it too.

   Change only what the answers require.

7. **Rewrite the task.** Keep its ID and file name. Use the same template as the `task-plan` skill (What / Why / How with "Done when", Decisions, Open questions), with:
   - **Depends on** and **Sources** brought up to date
   - **How** written against the code as it is now: real file paths, names, tables and columns. Say what already exists and what is left to do.
   - **Decisions:** keep the old ones that still hold, and add the user's new answers
   - **Open questions:** only drifts the user skipped. If any remain, set the status to **Blocked**.
   - a `## Groomed` section at the end (add a bullet if it exists): `- YYYY-MM-DD: <the drifts found and what changed, in one line each>`

   Every line must come from the code, the docs or the user's answers.

8. **Split, if the user agreed.** This task keeps one problem. Each other problem gets a new task with the next free ID (never reuse an ID), in the same template, with a Groomed bullet saying it was split from this task. Update **Depends on** in every task affected.

9. **Update the index.** In `docs/tasks/README.md`, update this task's title, status and dependencies, and add rows for any new tasks. Never remove or renumber rows.

   If the user chose to mark it Done: set **Status: Done** in the task file and its README row, then `git mv` the file to `docs/tasks/done/`. In the moved file, add one `../` to every relative link (`../engineering/` becomes `../../engineering/`). In `docs/tasks/README.md`, point the row's link at `done/TASK-XXX-short-name.md`. Never remove the row.

10. **Tell the user** in two or three lines: how many drifts were found, what changed in the task, which docs were updated, any new tasks, and whether the task is blocked. Don't repeat the task.
