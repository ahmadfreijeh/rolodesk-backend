# TASK-001: Project setup, lint and format, and config

- **Status:** To do
- **Depends on:** None
- **Sources:** [T003](../engineering/tdr/T003-core-stack.md), [T008](../engineering/tdr/T008-runtime-tooling.md), [architecture.md](../engineering/architecture.md#folder-layout), [architecture.md](../engineering/architecture.md#config)

## What

A TypeScript project on Node 22 that installs, type checks, builds and runs, with ESLint and Prettier, the folder layout from architecture.md, and config checked with Zod at start-up.

## Why

Every other task needs a project to add code to, a shared style that `npm run lint` checks, and safe settings. Setting these once keeps later tasks consistent (T008).

## How

**Project setup**

- `npm init`: `package.json` with `"type": "module"` and `"engines": { "node": ">=22 <23" }`. Add `.nvmrc` with `22`. Commit `package-lock.json`.
- Install TypeScript, `tsx` and `@types/node` as dev dependencies.
- `tsconfig.json`: strict mode, ES module output for Node 22, `src/` in, `dist/` out.
- Scripts: `dev` (tsx watch `src/server.ts`), `build` (tsc), `start` (node `dist/server.js`), `typecheck` (tsc with no output).
- Create the folders from [architecture.md](../engineering/architecture.md#folder-layout): `src/config`, `src/routes`, `src/schemas`, `src/controllers`, `src/services`, `src/repositories`, `src/errors`, `src/jobs`, `src/lib`, `tests/api`, `tests/services`.
- `src/server.ts` that only logs that it started (replaced in TASK-003), so `dev`, `build` and `start` have something to run.
- `.gitignore`: `node_modules`, `dist`, `.env`.

**Lint and format**

- Install ESLint, typescript-eslint, Prettier and eslint-config-prettier as dev dependencies.
- `eslint.config.js` (flat config): typescript-eslint recommended rules for `src/` and `tests/`, with eslint-config-prettier last so the two don't clash. Ignore `dist/`.
- `.prettierrc` and `.prettierignore` (`dist`, `package-lock.json`).
- Scripts: `lint` (eslint and `prettier --check`), `format` (`prettier --write`).

**Config checked with Zod**

- Install Zod.
- `src/config/index.ts`: a Zod schema for `PORT` (number), `LOG_LEVEL` (Pino levels), `DATABASE_URL` and `REDIS_URL` (URLs). Parse `process.env` once and export the typed result. On failure, print which values are wrong and exit with a non-zero code.
- The rest of the code reads config only from this module, never from `process.env`.
- `.env.example` with every value, pointing at a local Postgres and Redis (`localhost`). `.env` stays ignored.
- Load `.env` locally with Node 22's `--env-file` in the `dev` script.

**Done when:**

- `npm install`, `npm run typecheck`, `npm run build` and `npm start` all succeed on Node 22.
- `npm run lint` passes on the project's code, and fails on a file with a lint error or bad formatting.
- the app starts with a full `.env`, and refuses to start with a clear message when `DATABASE_URL` is missing or `PORT` isn't a number.

## Decisions

- npm, Node 22 LTS, ES modules, tsx for dev, tsc for build (T008).
- Folders by layer, tests in `tests/` at the root.
- You create the git repo and GitHub remote yourself; no task does it.
- ESLint (typescript-eslint, flat config) + Prettier (T008).
- Zod-checked env, `.env.example` committed, `.env` ignored, `--env-file` locally.

## Open questions

- None
