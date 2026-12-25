# T008: Runtime and tooling: Node 22 ESM, npm, ESLint + Prettier

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Before any code is written, the project needs a Node.js version, a module system, a package manager, and lint and format tools. T003 picked the core stack but not these.

## Decision

- **Node.js 22 LTS** with **ES modules** (`"type": "module"`).
- **tsx** to run TypeScript in development, **tsc** to build.
- **npm** as the package manager, with `package-lock.json` committed.
- **ESLint** (typescript-eslint, flat config) for linting and **Prettier** for formatting.
- Code is grouped **by layer** (see [architecture.md](../architecture.md#folder-layout)).

## Why

- **ESM works with Vitest** without extra setup (T006).
- **npm ships with Node**, so there's nothing extra to install.
- **ESLint + Prettier** are the most common pair for TypeScript.

## Alternatives considered

- **CommonJS.** Classic `require` output, but some newer packages are ESM only.
- **Node 24.** A newer line.
- **pnpm.** Faster with strict dependencies, but needs installing.
- **Biome.** One fast tool for lint and format, with fewer plugins.
- **Folders by module** (`src/modules/<area>/`). Keeps each area in one place; we chose by layer.

## Trade-offs

- ESM needs file extensions in relative imports, which is easy to forget.
- ESLint and Prettier are two tools to configure and keep from clashing.
- Grouping by layer spreads one area across several folders, so keeping modules isolated depends on review, not on the folder structure.
