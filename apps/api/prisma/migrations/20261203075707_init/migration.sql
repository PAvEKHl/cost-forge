-- CreateTable
CREATE TABLE "error_logs" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'web',
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "path" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "error_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "error_logs_createdAt_idx" ON "error_logs"("createdAt");
