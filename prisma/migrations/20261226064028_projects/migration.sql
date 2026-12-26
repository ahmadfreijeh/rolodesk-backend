-- CreateEnum
CREATE TYPE "project_status" AS ENUM ('Open', 'Closed');

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "main_contact_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "brief" TEXT NOT NULL,
    "call_budget_credits" DECIMAL(10,2) NOT NULL,
    "status" "project_status" NOT NULL DEFAULT 'Open',
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_restricted_companies" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "company_id" INTEGER NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_restricted_companies_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "client_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_account_id_main_contact_id_fkey" FOREIGN KEY ("account_id", "main_contact_id") REFERENCES "contacts"("account_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_restricted_companies" ADD CONSTRAINT "project_restricted_companies_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_restricted_companies" ADD CONSTRAINT "project_restricted_companies_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: rules the database backs up (TASK-019, database.md Rules the
-- database enforces). Prisma's schema can't express them.
ALTER TABLE "projects" ADD CONSTRAINT "projects_call_budget_credits_check" CHECK ("call_budget_credits" >= 0);

CREATE UNIQUE INDEX "project_restricted_companies_active_key" ON "project_restricted_companies" ("project_id", "company_id") WHERE "deleted_at" IS NULL;
