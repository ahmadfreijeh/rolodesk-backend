-- CreateTable
CREATE TABLE "experts" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "hourly_rate" DECIMAL(15,3) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "terms_signed_at" DATE,
    "conflict_check_passed" BOOLEAN,
    "compliance_recorded_by_id" UUID,
    "compliance_recorded_at" TIMESTAMPTZ(6),
    "expiring_soon" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "experts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expert_sectors" (
    "id" UUID NOT NULL,
    "expert_id" UUID NOT NULL,
    "sector_id" INTEGER NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expert_sectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employments" (
    "id" UUID NOT NULL,
    "expert_id" UUID NOT NULL,
    "company_id" INTEGER NOT NULL,
    "job_title" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employments_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "experts" ADD CONSTRAINT "experts_compliance_recorded_by_id_fkey" FOREIGN KEY ("compliance_recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expert_sectors" ADD CONSTRAINT "expert_sectors_expert_id_fkey" FOREIGN KEY ("expert_id") REFERENCES "experts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expert_sectors" ADD CONSTRAINT "expert_sectors_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employments" ADD CONSTRAINT "employments_expert_id_fkey" FOREIGN KEY ("expert_id") REFERENCES "experts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employments" ADD CONSTRAINT "employments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: rules the database backs up (TASK-014, database.md Rules the
-- database enforces). Prisma's schema can't express them.
ALTER TABLE "experts" ADD CONSTRAINT "experts_hourly_rate_check" CHECK ("hourly_rate" >= 0);

ALTER TABLE "employments" ADD CONSTRAINT "employments_dates_check" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

CREATE UNIQUE INDEX "expert_sectors_active_key" ON "expert_sectors" ("expert_id", "sector_id") WHERE "deleted_at" IS NULL;
