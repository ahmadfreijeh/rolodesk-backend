# Architecture

Stack: Node.js with TypeScript, Express 5, Postgres, Prisma, Zod, BullMQ with Redis (daily job), Pino with pino-http (logging), Vitest and Supertest (testing). Runtime and tooling: Node 22 with ES modules, npm, ESLint and Prettier (T008). Decisions are recorded in [tdr/](tdr/).

The backend is split into layers. Each layer has one job and only calls the layer below it.

## Overview

```mermaid
flowchart TD
    Req(["HTTP request"]) --> Route
    Job(["Daily job, 06:00 UTC"]) --> Service

    Route["Route<br/>auth → role check → Zod"] --> Controller["Controller<br/>HTTP in and out"]
    Controller --> Service["Service<br/>business rules, transactions"]
    Service --> Repo["Repository<br/>only layer that uses Prisma"]
    Repo --> DB[(Postgres)]

    Route -. rejects .-> Err
    Service -. throws .-> Err
    Err["Error handler"] --> Res(["Status, message, request ID"])
```

## Request flow

1. **Auth** works out who the user is. No signed-in user means the request is rejected.
2. **Role check** looks up the row in `role_permissions` for the user's role and the route's URL (PRD 01). The HTTP method picks the flag: `GET` needs `can_view`, `POST` needs `can_add`, `PUT` and `PATCH` need `can_edit`, `DELETE` needs `can_delete`. No row, or the flag is off, means the request is rejected. Roles and their rows are loaded by a seeder (see [database.md](database.md)). Actions that need a different role from the rest of the record, such as recording compliance, overriding the budget or marking a call paid and charged, have their own routes.
3. **Zod** checks the input. Bad input is rejected.
4. The **controller** passes the clean input and the current user to a service.
5. The **service** applies the business rules and calls repositories.
6. The **repository** reads and writes the database through Prisma.
7. The result goes back up, and the controller sends the response.

Steps 1 to 3 run before the controller, in that order. A request the user isn't allowed to make is rejected before its input is looked at.

The one exception is the health check, `GET /health`. It skips auth and the role check, so a monitoring tool can call it without signing in (PRD 05).

**Request ID.** Every request gets an ID from pino-http: the `X-Request-Id` request header if one is sent, otherwise a new UUID. It is on every log line for the request and is sent back in the `X-Request-Id` response header (T005).

## Auth

Sign-in uses server sessions stored in Postgres.

- **Sign in:** the user sends their email and password. The server checks the password against its bcrypt hash, saves a new session in Postgres, and sends the session ID back in an httpOnly cookie.
- **Every request:** the auth step reads the cookie, loads the session and its user, and puts the user and their role on the request. If there is no valid session, the request is rejected with 401.
- **Sign out:** the session is deleted.
- **Role changes** take effect on the user's next request, because the user is loaded fresh on every request.
- **Deleted users** are soft deleted (T007). Deleting a user removes their sessions, and the auth step rejects any user with `deleted_at` set.
- **Passwords** are stored only as bcrypt hashes. This covers the password an Admin sets for a new user and a user changing their own (PRD 01). Passwords never appear in logs (PRD 05).

## Daily job

The daily compliance job (PRD 05) isn't a request, so it skips the route, validation and controller. It calls the service layer directly, and the service uses repositories as usual. The compliance rules live in the service, so the job and the API always use the same rules.

The BullMQ worker runs in its own process (`src/worker.ts`, `npm run worker`), apart from the API (T004).

## Layers

### Route

**For:** mapping a URL and method to a controller, and attaching the middleware that runs before it: auth, role check and the Zod schema for that route.

**Doesn't touch:** business rules, services, repositories or Prisma.

### Validation (Zod)

**For:** checking the shape and types of the body, params and query. Turns raw input into typed, clean data.

**Doesn't touch:** the database. It can say "budget must be a number", not "this expert is already on the project".

### Controller

**For:** reading the validated input and the current user from the request, calling one service, and sending the HTTP response.

**Doesn't touch:** business rules, repositories or Prisma. It holds no logic beyond translating HTTP in and out.

### Service

**For:** all business rules. For example:

- **Compliance:** an expert can be Proposed only if terms were signed in the last 12 months and the conflict check passed.
- **Restricted companies:** an expert who currently works at one can't be Sourced or Proposed.
- **Budget:** a call can't be booked if it takes the project over budget, unless the owning PM recorded an override (saved as a log row, see [database.md](database.md)).
- **Audit:** every pipeline status change writes a row to `logs` (see [database.md](database.md)).
- **Ownership:** only the owning PM can edit a project, override its budget, or mark paid and charged. The route's role check only knows the role, so the service loads the project and checks the owner.

When an action saves several things that must succeed or fail together (a pipeline move and its log row, a completed call and the expert moving to Completed), the service starts a transaction and passes it to the repositories it calls.

**Doesn't touch:** Express (`req`, `res`) or Prisma directly.

### Repository

**For:** reading and writing data. This is the only layer that imports Prisma. Each method accepts an optional transaction from the service.

**Doesn't touch:** business rules or HTTP. It doesn't decide whether a write is allowed, only how to do it.

## Errors

- Services throw named errors, such as `Forbidden` or `RuleBroken`, with a plain message saying why (PRD 02: "the RA sees a plain message saying why").
- One Express error handler turns each error into an HTTP status and a response that holds the message and the request ID (PRD 05).
- Controllers don't catch errors themselves.
- Each named error maps to one status:

  | Error | Status |
  |---|---|
  | `Unauthorized` | 401 |
  | `Forbidden` | 403 |
  | `NotFound` | 404 (also any URL with no route) |
  | `Conflict` | 409 |
  | `RuleBroken` | 422 |
  | `ValidationError` (Zod) | 400, with the field issues (also a body that isn't valid JSON or is too large) |
  | Anything else | 500, code `InternalError`, with a generic message |

- Every error response has this shape:

  ```json
  { "error": { "code": "RuleBroken", "message": "Plain reason", "requestId": "..." } }
  ```

  A `ValidationError` also has `issues`: `[{ "path": "budget", "message": "Expected number" }]`.

## Config

`src/config/` reads `process.env` once at start-up and checks it with Zod. If a value is missing or wrong, the app refuses to start. `.env.example` lists every value and is committed; `.env` is not. Locally, Node 22's `--env-file` loads `.env`.

## Folder layout

Code is grouped by layer:

```
src/
  app.ts            Express app: middleware, routes, error handler
  server.ts         starts the HTTP server
  worker.ts         starts the BullMQ worker
  config/           env checked with Zod
  routes/
  schemas/          Zod schemas
  controllers/
  services/
  repositories/     the only folder that imports Prisma (client in prisma.ts)
  errors/           named errors and the error handler
  jobs/             BullMQ job definitions
  lib/              logger.ts, redis.ts
prisma/             schema and migrations
tests/
  api/              Supertest API tests
  services/         service unit tests, repositories mocked
```
