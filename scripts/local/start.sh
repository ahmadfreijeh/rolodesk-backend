#!/usr/bin/env sh
# One command for a local run (needs Postgres and Redis running): migrations, seed, the committed old CRM data, then the API and the worker.
set -e
[ -f .env ] || cp .env.example .env
npx prisma migrate deploy
npm run seed
npm run legacy:stage
npm run legacy:analyse
npm run legacy:fix -- --accept duplicate_email,duplicate_phone
npm run legacy:import
npm run legacy:score
trap 'kill 0' INT TERM
npm run dev &
npm run worker &
wait
