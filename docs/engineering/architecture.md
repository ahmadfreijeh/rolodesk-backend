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

   **For now:** until `role_permissions` is built, the role check is `requireRole(...roles)` on each route. It lets the request through only if the user's role is in the list, and otherwise rejects it with `Forbidden`. The `role_permissions` design above stays the target.
3. **Zod** checks the input. Bad input is rejected.
4. The **controller** passes the clean input and the current user to a service.
5. The **service** applies the business rules and calls repositories.
6. The **repository** reads and writes the database through Prisma.
7. The result goes back up, and the controller sends the response.

Steps 1 to 3 run before the controller, in that order. A request the user isn't allowed to make is rejected before its input is looked at.

**CORS** runs before every route. It allows only `FRONTEND_ORIGIN` and the `Content-Type` and `Authorization` request headers, and answers the browser's `OPTIONS` preflight with 204 without auth.

The one exception is the health check, `GET /health`. It skips auth and the role check, so a monitoring tool can call it without signing in (PRD 05).

**Request ID.** Every request gets an ID from pino-http: the `X-Request-Id` request header if one is sent, otherwise a new UUID. It is on every log line for the request and is sent back in the `X-Request-Id` response header (T005).

## Auth

Sign-in uses a JWT access token sent in the `Authorization` header (T009). There is no cookie, no session table and no refresh token.

- **Endpoints:** `POST /auth/login` (sign in), `POST /auth/logout` (sign out) and `GET /auth/me` (the current user and their role). Changing your own password comes later.
- **Sign in:** the user sends their email and password. The server checks the password against its bcrypt hash, signs a JWT and returns it in the body as `{ token, user }`. A wrong email, a wrong password and a deleted user all get the same 401 `Unauthorized` with "Invalid email or password", so nobody can tell which emails exist.
- **Token:** signed with HS256 using `JWT_SECRET`. It holds `sub` (user ID), `ver` (the user's `token_version`), `iat` and `exp`. The role is not in the token.
- **Token lifetime:** a fixed 7 days from sign-in. It isn't extended by activity.
- **Every request:** the client sends `Authorization: Bearer <token>`. The auth step checks the signature and expiry, loads the user and role from the database, and puts them on the request. It rejects with 401 if the header is missing, the token is bad or expired, the user is missing or deleted, or `ver` doesn't match `users.token_version`.
- **Sign out:** the user's `token_version` goes up by 1, so every token they hold stops working, on all devices. The client also drops its token.
- **Role changes** take effect on the user's next request, because the user is loaded fresh on every request.
- **Deleted users** are soft deleted (T007). The auth step rejects any user with `deleted_at` set, so they are locked out on their next request.
- **Passwords** are stored only as bcrypt hashes. This covers the password an Admin sets for a new user and a user changing their own (PRD 01). Changing a password will also raise `token_version`. Passwords and tokens never appear in logs (PRD 05, T005).

## Daily job

The daily compliance job (PRD 05) isn't a request, so it skips the route, validation and controller. It calls the service layer directly, and the service uses repositories as usual. The compliance rules live in the service, so the job and the API always use the same rules.

The BullMQ worker runs in its own process (`src/worker.ts`, `npm run worker`), apart from the API (T004).

- Each run sets `expiring_soon` on experts whose compliance is complete but expires within 30 days, and clears it from everyone else.
- A failed run is tried 3 times in total, waiting 1 minute, then 2. After that, the next run is the next day.

## Old CRM import

The import (PRD 06, T010) isn't a request either. It is four commands, and the whole import lives on its own in `scripts/legacy/import/`: `commands/` (entry points), `services/`, `repositories/` and `rules/`. Each command calls one service, and the services use the import's own repositories.

```mermaid
flowchart LR
    CSV[("CSV files")] --> Stage["legacy:stage"]
    Stage --> Rows[("import_rows")]
    Rows --> Analyse["legacy:analyse"] --> Rows
    Rows --> Fix["legacy:fix"] --> Rows
    Rows --> Import["legacy:import"] --> DB[("experts, clients,<br/>projects, ...")]
```

- Only `legacy:stage` reads the CSV files. Only `legacy:import` writes to the real tables.
- Every command handles clients, then experts, then projects, and takes `--entity` to run one only. Analyse, fix and import take `--dry-run`.
- The cleaning and matching rules are plain functions in `rules/`, so they can be tested without a database.
- **An exception to the layers (T001):** the import is used once, for the move from the old CRM, and then dropped. So it has its own repositories, which use Prisma and write straight to the app's tables (experts, clients, projects, companies, users), instead of going through each module's service. It reuses `src/lib/`, `src/types/` and the Prisma client from `src/repositories/prisma.ts`. Nothing in `src/` imports from it.
- `npm run build` compiles it too, so it runs with plain `node` in production. The generator isn't built.
- `legacy:score` reads `import_rows` and the generator's `ground-truth.json` and prints how well the import did, and saves the same report as `score.csv` beside the ground truth.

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
- **Budget:** a call that takes the project over budget is saved as Pending override until the owning PM approves or rejects it (saved on the call, see [database.md](database.md)). Until the override is built, such a booking is blocked.
- **Audit:** every pipeline status change writes a row to `logs` (see [database.md](database.md)).
- **Ownership:** only the owning PM can edit a project, override its budget, or mark paid and charged. The route's role check only knows the role, so the service loads the project and checks the owner.

When an action saves several things that must succeed or fail together (a pipeline move and its log row, a completed call and the expert moving to Completed), the service starts a transaction and passes it to the repositories it calls.

**Doesn't touch:** Express (`req`, `res`) or Prisma directly.

### Repository

**For:** reading and writing data. This is the only layer that imports Prisma, apart from the types files, which use its types and re-export its enums, and `src/lib/billing.ts`, which uses its `Decimal`. Each method accepts an optional transaction from the service.

**Doesn't touch:** business rules or HTTP. It doesn't decide whether a write is allowed, only how to do it.

## Lists

List endpoints are paged with `?page` (from 1, default 1) and `?pageSize` (default 20, max 100). The response is `{ "items": [...], "page": 1, "pageSize": 20, "total": 57 }`.

## Errors

- Services throw named errors, such as `Forbidden` or `RuleBroken`, with a plain message saying why (PRD 02: "the RA sees a plain message saying why").
- One Express error handler turns each error into an HTTP status and a response that holds the message and the request ID (PRD 05).
- Controllers don't catch errors themselves.
- The error handler also saves every error to a daily file, `logs/errors/YYYY-MM-DD.log` (T005).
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

`src/config/` reads `process.env` once at start-up and checks it with Zod. If a value is missing or wrong, the app refuses to start. `NODE_ENV` is `development`, `test` or `production`; it stops the seeder in production. `JWT_SECRET` signs the access tokens and must be at least 32 characters (T009). `FRONTEND_ORIGIN` is the one origin CORS allows (`http://localhost:3001` locally). `.env.example` lists every value and is committed; `.env` is not. Locally, Node 22's `--env-file` loads `.env`.

## Folder layout

Code is grouped by layer:

```
src/
  app.ts            Express app: middleware, routes, error handler
  server.ts         starts the HTTP server
  worker.ts         starts the BullMQ worker
  config/           env checked with Zod
  routes/
  middleware/       auth step, Zod body validation (validate.ts), role check (require-role.ts)
  schemas/          Zod schemas
  controllers/
  services/
  repositories/     the only folder that queries Prisma (client in prisma.ts)
  errors/           named errors and the error handler
  types/            all types and interfaces, one file per domain (plus the constant a type is built from, e.g. ROLE_NAMES)
  jobs/             BullMQ job definitions
  lib/              logger.ts, error-log.ts, redis.ts, password.ts, jwt.ts
prisma/             schema, migrations, seed.ts runner and seeders/ (npm run seed)
scripts/
  legacy/           old CRM tooling
    generator/      fake old CRM export for testing the import (npm run legacy:generate, TASK-027); not in the build
                    generate.ts is the entry point; constants/, helpers/ and services/ hold the rest
    import/         the old CRM import (legacy:stage, analyse, fix, import, score, PRD 06); in the build
                    commands/, services/, repositories/ (own Prisma access) and rules/ (no database)
tests/
  api/              Supertest API tests
  services/         service unit tests, repositories mocked
```

**Types.** Every `type` and `interface` lives in `src/types/`, in one file per domain named `<domain>.types.ts` (for example `users.types.ts`, `db.types.ts`, `errors.types.ts`). Other files import them with `import type` and declare none of their own. Prisma's generated model types (`User`, `Role`) are used straight from `@prisma/client`. A type built from a constant keeps that constant in the same file (for example `ROLE_NAMES` and `RoleName` in `roles.types.ts`), and code that needs the value imports it normally.
