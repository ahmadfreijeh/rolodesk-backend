# AI Log

An honest, dated summary of how this project is being built with AI (Claude Code). The AI drafted it from the saved sessions and git history, and I answered what those couldn't show. The longer day-by-day entries it replaces are in the git history of this file.

**When I worked:** in separate blocks of hours over the last three days before Monday, not full days. The recruiter's email gave me until Monday 28 December to submit, but I kept to the time box as much as I could.

**Scope:** there is a lot I would change later. For the sake of time, and because this assessment checks how I steer the AI, I stuck to the flow and the bare minimum of the product instead of focusing fully on the product. This is truest for the [frontend](https://github.com/ahmadfreijeh/rolodesk-fe): it is only linked to the backend at a basic level. It has its own skills and decision records, and plans and creates its own tasks with them. To stay in sync, it reads the backend's docs, through its Claude settings file, to see what we are working on. For a real production build I would steer the frontend the same way as the backend.

**Time spent:** about 18 hours, including the frontend repo. Worked out from the session times: Claude's work plus my checking after each reply, at most 15 minutes per check, with longer breaks left out. Time when the backend and frontend ran at the same time is counted once.

**Where it stands:** 35 tasks: 24 Done, 9 in QA (the legacy data generator and the old CRM import), 2 not built (sign-out and the logs table).

## Timeline

| Date | What we did | Time |
|---|---|---|
| 25 Dec, evening | PRDs, architecture, decision records, database design, project skills, project setup, sign-in, switch to JWT | 5 h |
| 26 Dec, night and morning | Role checks, companies, experts, compliance, clients, projects, pipeline, calls, daily compliance job | 5 h |
| 26 Dec, afternoon | Role access check, PRs, legacy data generator, code clean-up, time zones, errors file | 4 h |
| 27 Dec, midday and afternoon | Old CRM import: plan (PRD 06, T010, six tasks), stage, analyse, fix, import and score; call rate locked at booking | 4 h |

## How we split the work

- **Documents first.** Five PRDs, then the architecture, decision records and database design. The AI asked questions before writing, and I decided.
- **Then small tasks.** One problem per task, in dependency order, each with what, why, how and when it's done.
- **Same steps every time.** I had the AI write skills to plan, build, test and review tasks.
- **Merged to save time.** 11 setup tasks became 5, and 20 feature tasks became 13. The import was cut down to six tasks.
- **Groomed before building.** On the import, the groom step checked each task against the code and data first, and found 9 gaps each in TASK-033 and TASK-034 before any code was written.
- **Who did what.** The AI wrote most of the code and docs. I made the decisions, reviewed and corrected.

## Real prompts for six key tasks

Copied word for word. "[...]" marks a cut.

1. **PRDs**
   > Go one PRD at a time in this order: login, roles and access, then pipeline, then experts, clients and projects, then calls and billing, then the daily job and logs. Before each one, ask me whatever is unclear and wait for my answers. Don't assume anything, even small stuff. [...]
2. **Database fixes**
   > In the pipeline logs, save the old stage in before, because imported experts don't start at Sourced. Put budget overrides on the call with who and why, not only in logs. [...] Fees must work for currencies with 0 or 3 decimals. [...] Ask me before you change anything else.
3. **Switch to JWT**
   > Please change the auth to use a JWT access token in the Authorization header. No refresh token for now. Remove the cookies and the sessions table. On every request, still load the user from the database, so role changes and deleted users work right away. [...]
4. **Fee rules check**
   > fee = hourly rate × billable duration. Billable duration rounds up to the next 15 minutes, with a 30-minute minimum. The client is charged 1 credit per billable hour, with the same rounding. Experts are paid in their own currency (make sure we applied same rules)
5. **Legacy data generator**
   > /plan-task Build a legacy CRM data generator (script only: no PRD, no importer). [...]
   > - Generate clean data first, then add realistic mess on purpose: [...]
   > - Ground truth: which rows are really the same person, and every defect planted (file, row ID, type).
   > - Same seed must give the same files.
6. **Old CRM import steps**
   > I was thinking let's have a stage command, and an analyse command that will suggest the fixes or say it's good, and a fix command that will fix and clean rows, and import that will import the fixed or fully reviewed and accepted rows

## Main decisions

- **Stack:** Node.js, Express, Postgres, Prisma and Zod, because I know them and they fit the data. BullMQ for the daily job, because it retries.
- **Layers:** business rules live in services, and only repositories use Prisma.
- **Sign-in:** a 7-day JWT, with the user loaded fresh from the database on every request.
- **Data:** nothing is hard deleted.
- **Calls:** one call per expert per project. Times are stored in UTC, and fees are rounded half up.
- **Real data comes from the import,** so only roles and users are seeded.
- **I approve every merge.** The AI never merges unless I ask.
- **Import through a staging table:** every CSV row is staged once, then analysed, fixed and imported from the table, never from the files. Certain fixes are applied, guesses wait for a person, and duplicates are never merged on their own.
- **The import sits outside the layers,** in `scripts/legacy/import/` with its own repositories, because it is used once and then dropped.
- **A call locks the expert's rate and currency at booking,** so a later rate change doesn't change its fee.

## AI suggestions I turned down

- **Budget override on the pipeline entry:** it belongs on the call, because it's about one booking.
- **Separate compliance files:** it's small and belongs to the expert.
- **A separate "update docs" task:** docs should change together with the decision, or they go stale.
- **Writing tests inside each build:** I chose to decide per task. I would change this now (see Looking back).

## Where the AI went wrong

Not a full list: there were other mistakes, these are the main ones.

**I caught:**
- The first 6 commits had a Claude co-author line. I had the history rewritten and made it a rule.
- It created a `.env` and tried the example login on my database. That file is now blocked for it.
- It used role names as plain strings, and `count() > 0` to check that a row exists. I had both changed.
- It reported a gap in the restricted company rule that PRD 03 had already settled.
- It cut the seed output short and lost the new passwords. I made showing the full output a rule.
- The import score counted the broken-quote rows as rows that shouldn't fail. I had it fixed.

**Its own checks caught:**
- A signed token with a bad user ID gave a 500 instead of a 401.
- A second booking would have returned the wrong error.
- Two of its scripts for checking the generator were wrong, not the generator.
- The company rule in TASK-033 could only match 30 of 68 legal company names, so the task's own check could never pass.
- Locking the rate at booking left a fee on voided calls.

**My own changes that cost time:**
- Sign-in was designed with sessions, then changed to JWT before it was built.
- Company aliases, demo seeders, project editing, and the write APIs for experts and companies were built, then removed. We didn't need them in this phase.
- The import was planned inside `src/`, then moved to its own folder.
- Fees were worked out only when a call was completed. I had the rate locked at booking instead.
- I kept postponing the logs table and the budget override, so two of the six business rules aren't finished. Status changes aren't audited, and a PM can't approve an over-budget call: it's just blocked.

## Where I took over by hand

- Set up the GitHub repo.
- Kept the database login and `.env` to myself.
- Edited some code and docs directly. Which files: not recorded.

## The messy data

**How we made it realistic**
- The script makes 5,000 clean people first, then damages the data on purpose, so it knows the right answer for every defect.
- The mess has a cause: people entered twice, companies under old or short names, local date styles, and values typed by hand in many ways.
- Most kinds hit 2 to 10% of the rows they apply to.
- I added more currencies and mixed time zones. I took out calls, duplicate clients and rows with the wrong number of columns.
- An expert with no email is rejected, because we can't reach them.
- With seed 42: 5,400 expert rows, 200 clients, 500 projects, 7,234 defects and 240 rows to reject.

**How we checked it**
- The AI compared the files before and after the damage, on several seeds: every changed row is in the ground truth, and every defect is on the right line.
- The same seed gives identical files.
- I went through the list of defects and changed the ones I didn't want.

**How the import did** (seed 42, scored against the ground truth)
- 3,101 people became exactly one expert, none split and none wrongly merged. The other 1,899 wait in staging, mostly on blank values or guesses not accepted yet.
- All 246 rows that should fail failed, and none that shouldn't.
- Most value defects are found (rates, dates, time zones, picklists, emails, phones).
- Missed by design: companies under abbreviations or old names, and duplicates with a different email or a short first name (0 of 50 each).
- 341 of 500 projects imported; the rest wait for their client.

**Still weak**
- The generator checks were one-off scripts, and the generator has no tests in the repo. The import's rules have tests; its fix and import services don't yet.
- Duplicates are easier to match than real ones: at most two rows per person, and the phone number often matches.
- There are no lookalikes (different people who seem the same), so false merges won't be tested well.
- We had no real old CRM export to compare with.

## Before production

The business rules work, but the app is not ready for real users yet.

### Must have

- **Security:** HTTPS only, database closed to the internet, firewall, SSH keys only, regular updates, keys in a secret manager, login attempt limit, seed logins removed.
- **Accounts:** create users, change or reset a password, sign out; production roles and a first admin.
- **Monitoring:** Sentry, with real-time Slack alerts for a failed import, a missed daily compliance job or the app going down. No personal data in logs, Sentry or Slack.
- **Data:** backups with a tested restore, and a rule for how long we keep people's data.
- **Import:** built and scored on fake data only. Run it on the real export in staging, and add updating rows changed since the last run.
- **Fees:** finance checks them against real old calls before we pay anyone.

### Might have, or later

- **Workflow:** a Jira or Trello MCP in the project, so tasks stay in sync with the team.
- **Hardening:** Helmet security headers, gzip, request size limit, better health check.
- **Docker:** maybe later. For now the app runs with plain npm commands (`npm run local`) against a local Postgres and Redis.
- **Auth:** access and refresh tokens (short-lived access token), action-based permissions (`role_permissions` in place of `requireRole`), audit log, tests for `authenticate` (bad or expired token, deleted user, old token version, database error).
- **Notifications** in the app and by email, sent by a background job with retries so a failed email doesn't break the app or go out twice: compliance (expert needs approval or expires soon), project manager (project near its budget), associate (call scheduled, changed or coming soon).
- **Code:** a shared success/error response helper and a try/catch in every controller; clearer function naming (fine for now); one BullMQ job per chunk of 50 experts so a retry repeats only that chunk.
- **Import:** a review screen for staged rows (see issues, accept fixes, edit the cleaned record), running the import as a BullMQ job started by a command (PRD 06), and service tests for `legacy:fix` and `legacy:import` (TASK-034, TASK-035).
- **PM view:** budget use is built; pipeline counts and calls this week are not. Cut for time, behind the business rules.
- **UI:** basic because time was short and the business rules came first. Add the missing actions and updates, and improve it after sitting with the research team to see how they really work.

### Moving the team

We move in steps, not in one day.

1. **Staging:** production security, no real emails. Import the real data, the team checks it, fix and repeat.
2. **Production:** run the same import; old projects are read-only in the new CRM.
3. **One small team** takes new projects only and finishes old ones in the old CRM, so nobody does the work twice. Compliance works only in the new CRM from day one; teams still on the old CRM get view access to check approvals.
4. **Everyone else** moves one team at a time; the old CRM stays read-only for a few months.

**Rollback:** before the first team starts, agree when we stop, who decides, and how new-CRM work gets back to the old one.

## Looking back

- **Would cut:** keeping the frontend in sync with the backend.
- **Next time:**
  - Write tests with every task. I skipped them on most tasks to go faster, and some were added later in batches.
  - Finish the backend first and test it through the APIs, and build a basic frontend last.
  - Take longer to review code before pushing, and to review PRs.
- **Why not now:** short on time, and the goal was to show how I work.

## Session transcripts

- Not added yet.
