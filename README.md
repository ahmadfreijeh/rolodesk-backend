# rolodesk-backend

Backend for the Rolodesk CRM.

## Setup

**Prerequisites:** Node 22, Postgres 16+ and Redis 7+ running locally.

**Steps:**

1. `npm install`
2. Copy `.env.example` to `.env` and fill in your local values.
3. Run the migrations: `npx prisma migrate dev`
4. `npm run dev`

## Docs

See [docs/](docs/README.md) for the product requirements, the architecture, and the technical decision records.
