-- CreateEnum
CREATE TYPE "import_entity" AS ENUM ('client', 'expert', 'project');

-- CreateEnum
CREATE TYPE "import_status" AS ENUM ('staged', 'clean', 'needs_fix', 'approved', 'imported', 'failed', 'merged');

-- CreateTable
CREATE TABLE "import_rows" (
    "id" UUID NOT NULL,
    "entity" "import_entity" NOT NULL,
    "file" TEXT NOT NULL,
    "line" INTEGER NOT NULL,
    "legacy_id" TEXT,
    "raw" JSONB NOT NULL,
    "cleaned" JSONB,
    "status" "import_status" NOT NULL,
    "issues" JSONB NOT NULL DEFAULT '[]',
    "merged_into_id" UUID,
    "record_id" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_run_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_rows_entity_status_idx" ON "import_rows"("entity", "status");

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "import_rows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One staged row per old record: by its old CRM ID when it has one, otherwise by
-- its place in the file (PRD 06). Prisma can't express partial indexes.
CREATE UNIQUE INDEX "import_rows_entity_legacy_id_key" ON "import_rows" ("entity", "legacy_id") WHERE "legacy_id" IS NOT NULL;
CREATE UNIQUE INDEX "import_rows_file_line_key" ON "import_rows" ("file", "line") WHERE "legacy_id" IS NULL;
