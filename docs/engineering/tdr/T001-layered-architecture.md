# T001: Layered structure

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

The backend has many business rules (compliance, restricted companies, call budget, ownership, audit trail; PRDs 01 to 05). The API and the daily job both need these rules. We needed a code structure that says where each kind of code goes.

## Decision

Split the backend into layers. Each layer calls only the one below it:

route → validation (Zod) → controller → service → repository

- Routes attach auth, the role check and the Zod schema.
- Controllers only translate HTTP in and out.
- Services hold all business rules and transactions.
- Repositories are the only layer that uses Prisma.
- The daily job calls services directly.

Details are in [architecture.md](../architecture.md).

## Why

- **Easy to test later.** Services hold the rules and don't touch Express or Prisma, so they can be tested on their own once we add tests.
- **Prisma is kept in repositories.** Business rules don't depend on the ORM.
- **Clear for the team.** Everyone knows where each kind of code goes.

## Alternatives considered

None were seriously considered.

## Trade-offs

- More files and more boilerplate for each feature, even for simple reads.
- Simple changes, such as adding a field, often touch every layer.
- The structure is enforced only by convention and code review, so it can drift if nobody checks it.
