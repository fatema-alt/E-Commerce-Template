CREATE TABLE "cms_consumer_checkpoints" (
  "consumer" TEXT PRIMARY KEY,
  "sequence" BIGINT NOT NULL DEFAULT 0 CHECK ("sequence" >= 0),
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "cms_media_cleanup_jobs" (
  "id" TEXT PRIMARY KEY,
  "storageKey" TEXT NOT NULL UNIQUE,
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "cms_media_cleanup_jobs_completedAt_nextAttemptAt_idx" ON "cms_media_cleanup_jobs"("completedAt", "nextAttemptAt");
