# rolodesk-backend

Backend for the Rolodesk CRM.

## Setup

**Prerequisites:** Node 22, Postgres 16+ and Redis 7+ running locally.

**Steps:**

1. `npm install`
2. Copy `.env.example` to `.env` and fill in your local values.
3. Run the migrations: `npx prisma migrate dev`
4. Seed the roles and one local account per role: `npm run seed`. It prints the emails and passwords. To run only some seeders, name them: `npm run seed -- roles` or `npm run seed -- users`.
5. `npm run dev`
6. In a second terminal, `npm run worker` to run the background jobs (the daily compliance check at 06:00 UTC). It needs Redis; the API doesn't.

## Docs

See [docs/](docs/README.md) for the product requirements, the architecture, and the technical decision records.
