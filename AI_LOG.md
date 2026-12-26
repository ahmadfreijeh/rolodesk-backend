# AI Log

An honest, dated diary of how this project is being built with AI.

## 2026-12-25: Architecture doc and AI log skill

**Time spent:** 30–60 min

**How we split the work**
- I chose the stack, the layers and where the main rules go, then answered the AI's questions.
- The AI read the PRDs, asked about the gaps before writing, and wrote `docs/engineering/architecture.md` and the `ai-log` skill.
- The AI first put the engineering folder in the project root and drew the diagram as plain text. I changed both.
- The `/ai-log` command didn't load the first time I ran it, so the AI followed the skill's steps by hand for this entry.

**Main prompts**
- "Make an engineering folder with an architecture.md in it. We're going with Node.js, Express, Postgres, Prisma and Zod... layered: route, validation, controller, service and repo." I asked it to read `docs/prd` first, assume nothing, ask before writing, and keep it short.
- "The daily job calls the service layer directly, add that."
- "Move the engineering folder to docs."
- "Let's have a small diagram in the arch md explaining things." Then: "use mermaid for the diagram instead."
- "Add the auth mechanism to the doc."
- "Create a Claude Code skill that adds an entry to AI_LOG.md..."

**What I decided**
- Stack: Node.js, Express, Postgres, Prisma, Zod.
- Layers: route, validation, controller, service, repo. Zod does validation. Only the repo layer talks to Prisma.
- Business rules (compliance, restricted companies, budget, audit) go in the service layer.
- Role checks happen on the server before the controller, in this order: auth, role check, then Zod.
- Checks for "only the owning PM" go in the service layer.
- The service starts DB transactions and passes them to the repos.
- Errors: services throw named errors, and one Express error handler sends the status, message and request ID.
- The daily compliance job calls the service layer directly.
- Auth: sessions stored in Postgres, with the session ID in an httpOnly cookie. Passwords hashed with bcrypt.

**Suggestions I turned down**
- Putting the engineering folder in the project root: I wanted all docs together under `docs`.
- A plain-text diagram: Mermaid is easier to edit and renders on GitHub.
- Adding session length and how the session store reaches Postgres (through the repo layer or without Prisma): to be decided when auth is built.

## 2026-12-25: Technical decision records and doc indexes

**Time spent:** Under 30 min

**How we split the work**
- I listed the stack and asked for short decision records, without the AI making up my reasons.
- The AI read the PRDs and the architecture doc, proposed which records to write, and asked for my reasons and the alternatives I looked at. At first it asked in plain text. I asked for select mode, and it switched to multiple-choice questions.
- The AI wrote T001 to T006, index READMEs for `docs/`, `docs/prd/`, `docs/engineering/` and `docs/engineering/tdr/`, and a short root `README.md`. It also updated the stack line in `architecture.md`.
- The trade-offs in each record were written by the AI from general knowledge of the tools, not from me. I didn't change them.
- The AI named the folder `decisions/` at first, and I renamed it.
- The AI added `docs/README.md` without being asked. I kept it.
- My answer about Jest mentioned TypeScript, which wasn't in any doc. The AI spotted this and asked before adding it.

**Main prompts**
- "Let's write short decision records in the engineering folder, one file per decision, numbered T001, T002 and so on." Read `docs/prd` and `architecture.md` first, 3 to 6 records, don't make up my reasons, and ask before writing.
- "Select mode please."
- "Name the folder tdr."
- "Now add T006 for testing."
- "Add an index README to the tdr folder and other folders like engineering and prd."
- "Link the docs README from the main project README." Then: "add setup steps to the README."

**What I decided**
- 5 records to start (layers, sessions, core stack, BullMQ, Pino), then T006 for testing.
- Layers: easy to test later, Prisma kept in repos, clear for the team. No alternatives considered.
- Sessions in Postgres: instant sign-out and a fresh role on each request. Looked at JWT and sessions in Redis.
- Core stack: familiar, relational data fits, typed end to end. No alternatives considered. TypeScript added to the stack.
- BullMQ + Redis: retries and visibility, room for more jobs, familiar. Looked at node-cron.
- Pino: structured JSON, request IDs built in, redaction, fast. No alternatives considered.
- Testing: Vitest with service unit tests and Supertest API tests for now. Looked at Jest, but TypeScript and ES modules need extra config.
- Add BullMQ, Redis, Pino, TypeScript, Vitest and Supertest to the stack line in `architecture.md`.
- Setup steps in the README are postponed until the code exists.
- The reason for choosing Postgres over Redis for sessions is skipped for now.

**Suggestions I turned down**
- Asking questions in plain text: I wanted select mode.
- Naming the folder `decisions/`: we use `tdr` by team convention.
- Merging the BullMQ and Pino records into one: I kept them separate.

## 2026-12-25: Task workflow skills

**Time spent:** 30–60 min

**How we split the work**
- I described each skill in one or two lines and answered the AI's multiple-choice questions.
- The AI read the existing docs and the `ai-log` skill, asked about the gaps, and wrote six project skills (`task-plan`, `groom-task`, `implement-task`, `task-tests`, `review-branch`, `finalize`) and one agent (`task-tester`).
- The AI spotted two clashes and asked about them: task IDs `TXXX` would clash with the TDR numbers (T001…), and the name `code-review` would clash with Claude Code's built-in `/code-review`.
- The first `task-plan` draft had the AI never edit docs and plan an "Update database.md…" task instead. I changed it so docs are updated directly.
- None of the skills have been tested: there's no code, git repo or tasks yet.

**Main prompts**
- "task-planning skill: architecture and database first, What / Why / How, zero assumptions, Open Questions asked to me, one problem per task, TXXX index + README."
- "Update the plan-task skill so it updates any TDR or PRD whose decision changes. No stale TDRs or PRDs."
- "A groom-task skill for stale tasks: analyse the current logic and impact on the codebase, flag every drift from the code, PRDs, TDRs and prerequisites, ask questions, then rewrite the task."
- "An implement-task skill: only start when Open Questions = 0 and dependencies are Done; mark In Progress; build bottom-up; run lint, typecheck and tests; mark QA so we test manually."
- "code-review: review line by line for Node.js and Express standards, the documented architecture and patterns, no abstraction leakage, naming, isolated modules… finalize: verify tests pass, open a PR with the GitHub CLI, and wait for CI/CD to pass. Don't auto-merge…" The branch may hold several tasks, so rely on the actual branch changes.

**What I decided**
- Task planning reads the PRDs, architecture, database and TDRs first; it doesn't force architecture tasks to the front.
- Tasks live in `docs/tasks/`, one file each, with `docs/tasks/README.md` as the index.
- Task IDs are `TASK-001`, not `TXXX`, so they don't clash with TDRs.
- Skills that change a decision update every affected doc (PRDs, TDRs, `architecture.md`, `database.md`). TDRs are edited in place with a dated "Changed" note, not superseded.
- `groom-task`: one task per run, asks then fixes wrong docs, adds a "Groomed" note, proposes a split if a task covers two problems.
- `implement-task`: stops and suggests `/groom-task` on drift; reports lint/typecheck/test failures without fixing them; adds manual test steps when marking QA.
- Tests get their own skill (`task-tests`) and a `task-tester` agent that runs only if I say yes after implementing.
- The review skill is called `review-branch`. It fixes only the findings I approve.
- `finalize` reports CI failures and asks before fixing. It never merges or turns on auto-merge; it stops when CI passes and sends me the PR link.
- Skills are tested by me reviewing them, not with the AI's test runs.

**Suggestions I turned down**
- Planning a separate "Update docs" task instead of editing docs: docs must always match the decisions, and a separate task leaves them stale.
- Writing tests inside `implement-task`: a separate skill can be reused for any task, and I decide per task whether to spend time on tests.
- Fixing lint, typecheck and test failures until green in `implement-task`: I chose report only. Reason not recorded.
- Merging the PR (with or without marking tasks Done) after my approval: I merge PRs myself.

## 2026-12-26: Companies and sectors (TASK-012, TASK-013)

**Time spent:** Under 30 min

**How we split the work**
- I picked the tasks and branch through `/implement-task`, answered the AI's questions, and gave two corrections.
- The AI built TASK-012 (companies and sectors tables, slug helper, seeders with a starter list) and TASK-013 (`GET /sectors`, `GET /companies`, `POST /companies`, trigram index, OpenAPI entries), ran the checks and tried each Done-when item against the local database.
- The AI first built TASK-012 with a `company_aliases` table as the task said. I removed it, so the AI undid the uncommitted migration locally, rebuilt without aliases, and updated PRD 01, PRD 03, `database.md`, TASK-013 and TASK-016.
- The AI's first prefix question was unclear: I typed a full branch name as the prefix, so it asked again.
- A hand-written trigram index would have been dropped by Prisma's next migration. The AI caught this and also declared the index in the schema.
- One `prisma migrate dev` run hung on a prompt and had to be stopped.
- The AI used `'RA'`-style strings in `requireRole`. I asked for constants, so it added `ROLES` and used it in the routes and the users seeder.
- The AI split the work into four commits (docs, TASK-012, `ROLES` refactor, TASK-013) and pushed the branch.

**Main prompts**
- `/implement-task` for TASK-012, then for TASK-013.
- "Remove company aliases, I think no need for it in this phase."
- "requireRole should pass roles from the types file, not static strings." Then: "use ROLES in the users seeder too."
- "Commit TASK-012 and TASK-013 in grouped commits", then "push it".

**What I decided**
- Branch `feature/basic-core-crud-apis` from `feature/authentication`, and stay on it for TASK-013.
- No company aliases in this phase. All docs updated to match.
- TASK-013 gaps I answered: `GET /sectors` returns `{ items }`; items are `{ id, name, slug }`; lists sorted by name A to Z; a slug race returns 409.
- Prettier may format the files the AI wrote.
- Skip the task-tester agent for both tasks: I test manually first.
- Role names come from `ROLES`, so they live in one place.

**Suggestions I turned down**
- Keeping `company_aliases` (as the task and docs said): not needed in this phase.
- The proposed branch names `feature/TASK-012` and `feature/TASK-012-lookup-tables`: I used `feature/basic-core-crud-apis`.
- Role names as string literals in `requireRole`: one source of truth instead.

## 2026-12-26: Experts, compliance and expert search (TASK-014, TASK-015, TASK-016)

**Time spent:** Under 30 min

**How we split the work**
- I asked for three tasks to be done in a row without stopping, and named TASK-014 to TASK-016.
- The AI skipped the `/implement-task` questions, stayed on the current branch and built all three in one go: expert, sector link and role tables with two migrations, currency and date helpers, expert and role routes, `PUT /experts/:id/compliance`, `GET /experts` search with a trigram index, and the OpenAPI entries. It ran lint, typecheck and tests (28 pass, none new), and tried each Done-when item against the local database.
- Its first smoke test only had one sector in the "two sectors" case (the first sector picked was Automotive twice), so it ran that case again.
- The AI filled gaps the tasks didn't cover without asking, and listed them in each task's QA section.
- The AI first put compliance in its own `compliance.*` files. I asked to group it under experts, so it merged them into the expert files.
- The AI used `count() > 0` for "does this row exist" checks. I asked why not a find, and it switched them to `findUnique` / `findFirst`.
- The AI split the work into three commits, one per task, and checked each commit typechecks, lints and passes tests by itself.

**Main prompts**
- "Can you implement three tasks I give to you without stopping?" Then: "from 014 to 016".
- "I prefer to group compliance under expert because it's related to expert and doesn't contain too much logic."
- "Why not just find?" about `companyExists`, then "yes better, this is not best practice".
- "Commit each task separately."

**What I decided**
- Build TASK-014 to 016 in one run on `feature/basic-core-crud-apis`.
- Leave the work uncommitted at first so I could test it by hand, then commit one commit per task.
- Compliance lives in the expert files, not its own files, because it belongs to the expert and has little logic.
- Existence checks use a find, not `count`.
- I accept the AI's gap choices: all profile fields required (`bio` may be empty), `hourlyRate` and `currency` sent together on edit, a path ID that isn't a UUID gives 400, an unknown sector slug gives an empty list, and recording compliance returns the full expert.

**Suggestions I turned down**
- Running the task-tester agent for the three tasks: I test by hand first.
- Separate `compliance.*` files: compliance is small and belongs to the expert.
- `count() > 0` for existence checks: not best practice; a find is clearer.

## 2026-12-26: Clients, branch review, PR and CLAUDE.md (TASK-017)

**Time spent:** Under 30 min

**How we split the work**
- TASK-017 (clients) was built before this session: not recorded.
- The AI committed the TASK-017 work in three grouped commits (tables, API, docs) and pushed the branch. The push also sent an older docs commit that hadn't been pushed yet.
- With `/review-branch`, the AI read every changed line from TASK-006 to TASK-017 against the docs and TDRs. It found five problems and asked about two open points. I chose a fix for each one, and the AI made them, added a fixed-clock compliance test (33 tests pass), then committed in three grouped commits and pushed.
- With `/finalize`, the AI opened PR #2 and waited for CI, which passed. It didn't merge.
- With `/init`, the AI wrote `CLAUDE.md` from the docs, code and my saved preferences. Then it committed and pushed it.

**Main prompts**
- "Commit in grouped commits", then "push it".
- `/review-branch`, then "commit in grouped commits and push".
- `/finalize`.
- "Create the claude md file", then "commit it and push".

**What I decided**
- A module uses another module only through its service, so the experts service checks companies and sectors through their services.
- When a service checks a date pair, it still gives 400 `ValidationError`, so it matches the Zod check.
- Fix all the other review findings: the compliance controller calls one service, add the TASK-015 fixed-clock test, move the misplaced schema comment, and put the `ROLES` import last in routes.
- Commits carry only my name, with no Claude attribution.

**Suggestions I turned down**
- None

## 2026-12-26: Calls: plan, book, complete, void and budget use (TASK-023 to TASK-026)

**Time spent:** Under 1 hour

**How we split the work**
- With `/task-plan`, the AI read the PRDs, database.md, architecture.md and the pipeline tasks, then asked me about the open points in rounds. I answered, cut the scope (no budget override, no paid/charged markers) and confirmed the plan. The AI wrote TASK-023 to TASK-026 and updated PRD 04, database.md, architecture.md, T007 and TASK-022.
- With `/implement-task`, the AI built each task bottom-up on a new branch, updated the API spec, ran the checks and did a live check on the local database. I picked the task, the branch and the answers to the gaps it found.
- Mistakes the AI caught and fixed along the way: in TASK-023 it first checked the stage before "already has a call", so a second booking would have given 422 instead of 409. Its JSON rewrite of the API spec dropped the Prettier layout until it ran Prettier. A first SQL setup command and a rate edit (currency missing) failed in the live checks and were redone.
- At my request, the task-tester agent wrote 110 tests for TASK-023 to TASK-025, then the TASK-026 tests. TASK-026 changed the budget sum to one query, which broke two of the earlier tests. I had the tester rewrite them, and the suite ended at 160 passing tests.
- The AI committed in grouped commits (my name only) and pushed `feature/call-implemenation` twice. The first `/ai-log` attempt was interrupted.

**Main prompts**
- `/task-plan` "the call feature extension for the project implementation per entity".
- "Let's skip budget override implementation for now and focus on call implementation."
- "Yes, write the tasks and update the docs."
- `/implement-task` TASK-023, TASK-024, TASK-025 and TASK-026.
- A check that the fee, billable time, credits and currency rules match what I described.
- "Run test for call tasks", then "commit in grouped commits and push" (twice).

**What I decided**
- Call routes and code live under the pipeline entry in the projects files, not in a calls module.
- The API takes and returns call times in UTC. The frontend shows them in the user's time zone.
- Calls show on each pipeline entry in the project details. There's no separate calls list.
- A closed project blocks completing a call too, not just booking (PRD 04, open question 3).
- `startsAt` must be in the future. Planned and actual lengths are 1 to 480 minutes.
- Booking doesn't check compliance or restricted companies again.
- The budget override, when built, works on the call: an over-budget booking is saved as Pending override, and the owning PM approves or rejects it, with who, why and when saved on the call. For now an over-budget booking is just blocked.
- Voiding a call is its own task. The projects list and details both show `creditsUsed` and `overBudget`.
- Completing a call for a deleted expert returns 404 for now. Later, deleting an expert should be blocked while they have a booked call.
- Fees are rounded half up.
- Deferred, not rejected: the budget override and its open points (rebooking after Void, whether Pending calls count, the PM decision route), and the paid/charged markers ("amounts are enough" for now).
- Tests skipped while building each task, then written for all four tasks afterwards by the task-tester agent.

**Suggestions I turned down**
- Storing the budget override as columns on the pipeline entry: an override is about one booking, so it belongs on the call.

## 2026-12-26: Clean-code session, time zones and errors file

**Time spent:** Under 1 hour

**How we split the work**
- I gave small changes one at a time in chat, without task files. The AI made each one, ran lint, typecheck and tests, and committed and pushed when I said so, on `refactor/clean-code-phase-1`.
- **Removed:** all seeders except roles and users, because the data will come from the import of the old CRM export. `POST /companies` and the add/edit APIs for experts and employments (add, edit, delete) are gone too, because the UI doesn't use them. Before removing the expert and employment APIs, the AI checked whether anything in the project used them.
- **Cleaned up:** the auth service, comments in the repositories, routes and services, and statuses and stages now use the Prisma enums. The daily compliance job reads experts in chunks of 50.
- **Added:** `FUTURE.md` for things skipped for now, time zones for experts and client contacts (with a snapshot on the pipeline entry), and a daily file of API errors.
- The AI checked the code against the six business rules in the case study. The budget override (rule 3) and the audit log (rule 5) aren't built yet. The AI suggested doing them next, but they weren't started. When they will be done: not recorded.
- Mistake: the AI reported a gap in the restricted company rule (a job with a future end date doesn't count as current) in three status lists. I pointed out it was already solved: PRD 03 had settled that a role with an end date is past.
- The suite ended at 212 passing tests. It dropped from 228 to 204 when the removed routes' tests went, then 8 were added. `npm run seed` and the worker weren't run after the changes.

**Main prompts**
- "Remove seeder just keep users and roles and we will rely on the import".
- "Create a file called FUTURE.md. It should be a simple list of short points for things we may add later".
- Remove the expert and employment write APIs: "apis are not used in our ui so no need for them".
- "Some types could be used from the prisma enum instead of re-writing them".
- "Let's update in chunks of 50 for the runComplianceJob".
- A double check of the six business rules.
- Add time zones for experts and clients to the database and return them in the APIs, then keep a snapshot in case the expert changes theirs.
- "Let's save the full error in errors file based on date as basic observability".

**What I decided**
- Seeders cover only roles and users. Everything else waits for the import.
- APIs the UI doesn't use are removed. `POST /companies` is noted in `FUTURE.md`, the expert and employment ones are not.
- Not everything needs a comment: clear code goes without one (now a rule in `CLAUDE.md`).
- `authenticate` uses one try/catch, and `signIn` one OR check. The AI kept database errors as 500 instead of turning them into 401.
- The expert's time zone is saved on the pipeline entry, so a later change to their profile doesn't change it there.
- The errors file stays basic: one file per day, for debugging API errors.
- Left for later in `FUTURE.md`: a response and error helper with try/catch in controllers, tests for `authenticate`, clearer function names, one job per chunk, separate pipeline and call APIs per project, and showing and setting time zones.

**Suggestions I turned down**
- An API to set time zones: not needed in this phase, maybe later once the UI has the forms.
