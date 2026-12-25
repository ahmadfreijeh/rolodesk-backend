# PRD 05: Daily Job and Logs

## Goal

Warn the team before an expert's compliance runs out, and give the team what it needs to see that the app is running and to trace problems.

## Daily compliance job

**When**
- Runs once a day at 06:00 UTC, in the background.

**What it checks**
- Compliance expires 12 months after the date the expert signed the terms. The conflict check doesn't expire. (See PRD 03.)
- The job flags every expert whose compliance is complete today but will expire within the next 30 days.
- A flagged expert is flagged again each day until their compliance is renewed.
- Experts whose compliance has already expired aren't part of this job in version 1.

**Output**
- One log line for each flagged expert.
- The expert shows an **Expiring soon** badge in the app.
- Experts can be filtered by this badge in search.
- Everyone who can see experts can see the badge.
- When a CO records a new terms date, the badge clears right away.

## Logs

- Logs are structured: every line holds its details in fixed, named parts, not as free text.
- Every request gets its own request ID, and every log line for that request carries it.
- When the user sees an error, the message shows the request ID so they can report it.
- Passwords never appear in the logs.

## Health check

- A health check says whether the app is running.
- It checks only the app itself, not its data.
- It is `GET /health` and needs no sign-in, so a monitoring tool can call it.

## Not in version 1

- Listing experts whose compliance has already expired.
- Reminders and real emails.
- Health checks that cover the data or other services.

## Open questions

1. **Clearing the badge.** Settled: it clears right away when a CO records a new terms date.
2. **Health check access.** Settled: anyone can call `GET /health` without signing in.
