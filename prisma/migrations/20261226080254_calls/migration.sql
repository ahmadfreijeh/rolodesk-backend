-- CreateEnum
CREATE TYPE "call_status" AS ENUM ('Pending override', 'Scheduled', 'Completed', 'Void');

-- CreateTable
CREATE TABLE "calls" (
    "id" UUID NOT NULL,
    "pipeline_entry_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "planned_minutes" INTEGER NOT NULL,
    "actual_minutes" INTEGER,
    "billable_minutes" INTEGER,
    "status" "call_status" NOT NULL,
    "rate_snapshot" DECIMAL(15,3),
    "currency_snapshot" CHAR(3),
    "fee_amount" DECIMAL(15,3),
    "credits" DECIMAL(10,2),
    "expert_paid" BOOLEAN NOT NULL DEFAULT false,
    "client_charged" BOOLEAN NOT NULL DEFAULT false,
    "booked_by_id" UUID NOT NULL,
    "completed_by_id" UUID,
    "completed_at" TIMESTAMPTZ(6),
    "override_by_id" UUID,
    "override_reason" TEXT,
    "override_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "calls_pipeline_entry_id_key" ON "calls"("pipeline_entry_id");

-- AddForeignKey
ALTER TABLE "calls" ADD CONSTRAINT "calls_pipeline_entry_id_fkey" FOREIGN KEY ("pipeline_entry_id") REFERENCES "pipeline_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calls" ADD CONSTRAINT "calls_booked_by_id_fkey" FOREIGN KEY ("booked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calls" ADD CONSTRAINT "calls_completed_by_id_fkey" FOREIGN KEY ("completed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calls" ADD CONSTRAINT "calls_override_by_id_fkey" FOREIGN KEY ("override_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (database.md, Rules the database enforces): no zero or negative
-- call lengths.
ALTER TABLE "calls" ADD CONSTRAINT "calls_planned_minutes_check" CHECK ("planned_minutes" > 0);
ALTER TABLE "calls" ADD CONSTRAINT "calls_actual_minutes_check" CHECK ("actual_minutes" > 0);
