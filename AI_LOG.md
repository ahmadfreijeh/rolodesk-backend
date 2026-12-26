# AI Log

An honest, dated summary of how this project is being built with AI (Claude Code). It covers 25 and 26 December 2026. The AI drafted it from the saved sessions and git history, and I answered what those couldn't show. The longer day-by-day entries it replaces are in the git history of this file.

**Time spent:** about 13 hours, including the frontend repo.

**Where it stands:** 29 tasks: 9 Done, 18 built and in QA, 2 not built (sign-out and the logs table). The legacy import isn't built yet.

## Timeline

| Date | What we did |
|---|---|
| 25 Dec, evening | PRDs, architecture, decision records, database design, project skills, project setup, sign-in |
| 26 Dec, night and morning | Role checks, companies, experts, compliance, clients, projects, pipeline, calls, daily compliance job |
| 26 Dec, afternoon | Legacy data generator, code clean-up, time zones, errors file |

## How we split the work

- **Documents first.** Five PRDs, then the architecture, decision records and database design. The AI asked questions before writing, and I decided.
- **Then small tasks.** One problem per task, in dependency order, each with what, why, how and when it's done.
- **Same steps every time.** I had the AI write skills to plan, build, test and review tasks.
- **Merged to save time.** 11 setup tasks became 5, and 20 feature tasks became 13.
- **Who did what.** The AI wrote most of the code and docs. I made the decisions, reviewed and corrected.

## Real prompts for five key tasks

Copied word for word. "[...]" marks a cut.

1. **PRDs, 25 Dec 19:28**
   > Go one PRD at a time in this order: login, roles and access, then pipeline, then experts, clients and projects, then calls and billing, then the daily job and logs. Before each one, ask me whatever is unclear and wait for my answers. Don't assume anything, even small stuff. [...]
2. **Database fixes, 25 Dec 21:46**
   > In the pipeline logs, save the old stage in before, because imported experts don't start at Sourced. Put budget overrides on the call with who and why, not only in logs. [...] Fees must work for currencies with 0 or 3 decimals. [...] Ask me before you change anything else.
3. **Switch to JWT, 25 Dec 23:34**
   > Please change the auth to use a JWT access token in the Authorization header. No refresh token for now. Remove the cookies and the sessions table. On every request, still load the user from the database, so role changes and deleted users work right away. [...]
4. **Fee rules check, 26 Dec 10:18**
   > fee = hourly rate × billable duration. Billable duration rounds up to the next 15 minutes, with a 30-minute minimum. The client is charged 1 credit per billable hour, with the same rounding. Experts are paid in their own currency (make sure we applied same rules)
5. **Legacy data generator, 26 Dec 12:30**
   > /plan-task Build a legacy CRM data generator (script only: no PRD, no importer). [...]
   > - Generate clean data first, then add realistic mess on purpose: [...]
   > - Ground truth: which rows are really the same person, and every defect planted (file, row ID, type).
   > - Same seed must give the same files.

## Main decisions

- **Stack:** Node.js, Express, Postgres, Prisma and Zod, because I know them and they fit the data. BullMQ for the daily job, because it retries.
- **Layers:** business rules live in services, and only repositories use Prisma.
- **Sign-in:** a 7-day JWT, with the user loaded fresh from the database on every request.
- **Data:** nothing is hard deleted.
- **Calls:** one call per expert per project. Times are stored in UTC, and fees are rounded half up.
- **Real data comes from the import,** so only roles and users are seeded.
- **I approve every merge.** The AI never merges unless I ask.

## AI suggestions I turned down

- **Budget override on the pipeline entry:** it belongs on the call, because it's about one booking.
- **Separate compliance files:** it's small and belongs to the expert.
- **A separate "update docs" task:** docs should change together with the decision, or they go stale.
- **Writing tests inside each build:** I chose to decide per task. I would change this now (see the end).

## Where the AI went wrong

**I caught:**
- **25 Dec:** the first 6 commits had a Claude co-author line. I had the history rewritten and made it a rule.
- **25 Dec:** it created a `.env` and tried the example login on my database. That file is now blocked for it.
- **26 Dec:** it used role names as plain strings, and `count() > 0` to check that a row exists. I had both changed.
- **26 Dec:** it reported a gap in the restricted company rule that PRD 03 had already settled.

**Its own checks caught:**
- **26 Dec:** a signed token with a bad user ID gave a 500 instead of a 401.
- **26 Dec:** a second booking would have returned the wrong error.
- **26 Dec:** two of its scripts for checking the generator were wrong, not the generator.

**My own changes that cost time:**
- Sign-in was designed with sessions, then changed to JWT before it was built.
- Company aliases, demo seeders, project editing, and the write APIs for experts and companies were built, then removed. We didn't need them in this phase.
- I kept postponing the logs table and the budget override, so two of the six business rules aren't finished. Status changes aren't audited, and a PM can't approve an over-budget call: it's just blocked.

## Where I took over by hand

- Set up the GitHub repo.
- Kept the database login and `.env` to myself.
- Edited some code and docs directly. Which files: not recorded.

## The messy data (26 Dec)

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

**Still weak**
- These checks were one-off scripts. The generator has no tests in the repo.
- Duplicates are easier to match than real ones: at most two rows per person, and the phone number often matches.
- There are no lookalikes (different people who seem the same), so false merges won't be tested well.
- We had no real old CRM export to compare with.

## What I would change next time

- Write tests with every task. I skipped them on most tasks to go faster, and some were added later in batches.

## Session transcripts

- Not added yet.
