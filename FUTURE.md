# Future

Things we may add later, skipped for now to save time. One line each.

- Controllers: add a shared helper for success and error responses, and a try/catch in every controller function.
- Tests: add tests for `authenticate` (bad or expired token, deleted user, old token version, database error).
- Companies: add `POST /companies` so RAs can add a company (the UI has no way to do it yet).
- Naming: follow a different naming convention for functions, because the current names are not clear enough (good for now).
- Daily job: run a separate BullMQ job per chunk of 50 experts, so a retry repeats only the failed chunk.
- Projects: split pipeline entries and calls out of `GET /projects/:id` into their own APIs per project, for smaller controllers and queries and faster loading.
- Time zones: calls are saved in UTC; when scheduling or showing a call in the UI, convert the time using the time zone of the user, expert or client contact.
- Time zones: add APIs to set the time zone of users, experts and client contacts, once the UI has the forms for it.
- Sign-in: return a refresh token along with the access token, instead of only an access token, so the access token can be short-lived.
