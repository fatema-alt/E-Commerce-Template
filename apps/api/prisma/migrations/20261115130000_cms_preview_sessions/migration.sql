CREATE TABLE "cms_preview_sessions" (
  "id" TEXT PRIMARY KEY,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "actorId" TEXT NOT NULL REFERENCES "admin_users"("id") ON DELETE CASCADE,
  "sessionId" TEXT NOT NULL REFERENCES "admin_sessions"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('PAGE', 'BUILDER_TEMPLATE')),
  "key" TEXT NOT NULL,
  "versionId" TEXT NOT NULL REFERENCES "cms_versions"("id") ON DELETE RESTRICT,
  "designVersionId" TEXT REFERENCES "cms_versions"("id") ON DELETE RESTRICT,
  "productId" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "cms_preview_actor_created_idx" ON "cms_preview_sessions"("actorId", "createdAt");
CREATE INDEX "cms_preview_expiry_idx" ON "cms_preview_sessions"("expiresAt");
