-- Hand-written: partial, any-case search on expert names with ILIKE
-- (TASK-016). pg_trgm was enabled in the companies_name_trgm migration.
CREATE INDEX "experts_name_trgm_idx" ON "experts" USING GIN ("name" gin_trgm_ops);
