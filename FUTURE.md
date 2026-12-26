# Future

Things we may add later, skipped for now to save time. One line each.

- Controllers: add a shared helper for success and error responses, and a try/catch in every controller function.
- Tests: add tests for `authenticate` (bad or expired token, deleted user, old token version, database error).
- Companies: add `POST /companies` so RAs can add a company (the UI has no way to do it yet).
- Naming: follow a different naming convention for functions, because the current names are not clear enough (good for now).
- Daily job: run a separate BullMQ job per chunk of 50 experts, so a retry repeats only the failed chunk.
