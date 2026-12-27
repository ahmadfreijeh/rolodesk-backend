-- CreateTable
CREATE TABLE "company_aliases" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "company_aliases_name_trgm_idx" ON "company_aliases" USING GIN ("name" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "company_aliases" ADD CONSTRAINT "company_aliases_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: a name means one company, in any case (database.md). Prisma
-- can't express an index on lower(name).
CREATE UNIQUE INDEX "company_aliases_name_lower_key" ON "company_aliases" (lower("name"));
