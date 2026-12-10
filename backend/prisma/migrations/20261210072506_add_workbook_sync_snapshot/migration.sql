-- CreateTable
CREATE TABLE "workbook_sync_snapshots" (
    "id" UUID NOT NULL,
    "sync_date" TEXT NOT NULL,
    "users" JSONB NOT NULL DEFAULT '[]',
    "teams" JSONB NOT NULL DEFAULT '[]',
    "workbooks" JSONB NOT NULL DEFAULT '[]',
    "salepoint" JSONB NOT NULL DEFAULT '{}',
    "reports" JSONB NOT NULL DEFAULT '{}',
    "eod" JSONB NOT NULL DEFAULT '[]',
    "tasks" JSONB NOT NULL DEFAULT '[]',
    "counts" JSONB NOT NULL DEFAULT '{}',
    "synced_by" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workbook_sync_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workbook_sync_snapshots_sync_date_key" ON "workbook_sync_snapshots"("sync_date");
