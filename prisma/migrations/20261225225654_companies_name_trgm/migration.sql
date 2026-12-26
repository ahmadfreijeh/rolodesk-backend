-- Hand-written: partial, any-case search on company names with ILIKE
-- (TASK-013, database.md Why Postgres). Prisma's schema can't express it.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "companies_name_trgm_idx" ON "companies" USING GIN ("name" gin_trgm_ops);
