---
name: task-plan
description: Break a feature, PRD or area of work into small implementation tasks in docs/tasks/, one problem per task, each with What / Why / How. Reads the PRDs, architecture, database and TDRs first, assumes nothing, and asks the user every open question before writing. Updates any PRD, TDR, architecture or database doc whose decision changes, so no doc goes stale. Keeps docs/tasks/README.md as the index.
disable-model-invocation: true
---

# Task plan

Turn what the user wants built into tasks in `docs/tasks/`, plus an index in `docs/tasks/README.md`.

## Rules

- **Docs first.** The PRDs say what to build. `architecture.md`, `database.md` and the TDRs say how. Every task must fit them. A task that doesn't fit them is a sign that either the task or the docs are wrong, so ask; never quietly work around them.
- **Zero assumptions.** Only write what the docs say or what the user told you. If something is unclear, missing or could go two ways (a field, a status code, a role, an edge case, who may do what), it's an open question, not a guess. Small "obvious" guesses are the ones that cause rework, so ask about them too.
- **Ask, don't park.** Put open questions to the user before writing any task. Only a question the user chooses to skip stays in the task as an open question.
- **One problem per task.** A task solves one thing that can be built, reviewed and checked on its own. If its title needs "and", or its How touches two unrelated features, split it. Don't split so far that a task can't be checked on its own (a Zod schema alone is not a task; the endpoint that uses it is).
- **Keep it short.** Plain words, bullets, no filler. Same tone as the other docs in `docs/`.

## Steps

1. **Read the context.** Before thinking about tasks, read:
   - the PRD(s) for the work in `docs/prd/` (and `docs/prd/README.md`)
   - `docs/engineering/architecture.md`
   - `docs/engineering/database.md`
   - every TDR in `docs/engineering/tdr/`
   - `docs/tasks/README.md` and any task it lists (Done tasks are in `docs/tasks/done/`), if they exist, to find the next ID and avoid planning work that already has a task

   If the user's request is vague ("plan the pipeline"), find the matching PRD. If none matches, ask which one.

2. **List the open questions.** Go through the work and write down everything the docs don't settle, for example:
   - behaviour the PRD doesn't describe (edge cases, errors, limits, empty states)
   - a table, column or rule the work needs that isn't in `database.md`
   - something the PRD asks for that conflicts with the architecture or a TDR
   - who is allowed to do it, if the PRD doesn't say
   - work that is in scope versus left for later

3. **Ask the user.** Use AskUserQuestion with multiple-choice options (up to 4 questions per round, as many rounds as needed). Each question must stand on its own: say what you found and where. Put your recommended option first. Keep asking until every question is answered or the user skips it. Don't write tasks yet.

   Note every answer that changes what a doc says: a PRD's behaviour, a TDR's decision, `architecture.md` or `database.md`. Those docs get updated in step 5, so the tasks and the docs never disagree.

4. **Propose the plan.** Show the user, in one message:
   - the planned tasks as a short list: ID, title, and what each depends on, in build order
   - the doc changes: for each doc, one line on what will change and which answer caused it

   Ask them to confirm or change it before writing files.

5. **Update the docs that changed.** Before writing tasks, bring every affected doc in line with the user's answers, so no doc is left stale:
   - **PRD:** change the requirement text in place. Keep the PRD's existing structure.
   - **TDR:** edit it in place. Rewrite the Decision, Why and Alternatives so they describe the new choice, set the Date to today, and add a `## Changed` section at the end (or a new bullet if it exists): `- YYYY-MM-DD: <what changed> — <why, from the user's answer>`. Don't create a new TDR for a changed decision. Update its row in `docs/engineering/tdr/README.md` too (title and decision summary).
   - **New decision** with no TDR yet: only write a new TDR if the user agreed to it in step 4, using the next T-number and the same format as the others, and add it to `docs/engineering/tdr/README.md`.
   - **`architecture.md` / `database.md`:** update the text, tables and Mermaid diagrams that the change touches.
   - Then search `docs/` for other places that state the old decision (other PRDs, TDRs, READMEs, earlier tasks) and fix those too.

   Change only what the answers require; don't rewrite or tidy anything else.

6. **Write one file per task** at `docs/tasks/TASK-XXX-short-name.md` (three digits, continuing from the highest existing ID; never reuse an ID). Use this template:

   ```markdown
   # TASK-XXX: <title>

   - **Status:** To do
   - **Depends on:** TASK-XXX, … (or "None")
   - **Sources:** [PRD 02](../prd/02-pipeline.md), [T001](../engineering/tdr/T001-layered-architecture.md), …

   ## What

   <The one problem this task solves, in one or two sentences. What exists when it's done.>

   ## Why

   <Why it's needed: the PRD requirement or rule it serves, and what breaks or is missing without it.>

   ## How

   - <Steps in terms of the architecture: which route, Zod schema, controller, service, repository, table or job. Name the real tables and columns from database.md.>
   - <Business rules and where they go (service layer), errors thrown, transactions.>
   - **Done when:** <checks that prove it works, e.g. "POST /projects returns 403 for a non-owner PM".>

   ## Decisions

   - <Answers the user gave in step 3 that shape this task. "None" if there are none.>

   ## Open questions

   - <Only questions the user chose to skip. "None" if there are none.>
   ```

   If a task still has open questions, set its status to **Blocked** instead of **To do**.

   Every line in How must come from the docs or the user's answers. Link the source when it helps.

7. **Update the index.** Create or update `docs/tasks/README.md`:

   ```markdown
   # Tasks

   Implementation tasks, in build order. Each one solves one problem and says what, why and how.

   | ID | Task | Status | Depends on |
   |---|---|---|---|
   | [TASK-001](TASK-001-short-name.md) | <title> | To do | None |
   ```

   Add new rows; never remove or renumber existing ones. Rows for Done tasks link to `done/TASK-XXX-short-name.md`. If `docs/README.md` has no row for `tasks/`, add one: `| [tasks/](tasks/) | Implementation tasks: what to build, why, and how |`.

8. **Tell the user** what was written in two or three lines: how many tasks, which are blocked and why, and which docs were updated. Don't repeat the tasks.
