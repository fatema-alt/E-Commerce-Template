-- Additive only. Existing content, publication pointers and immutable rows are
-- preserved. Deploy compatible readers before enabling the site feature flag.
ALTER TYPE "CmsDocumentKind" ADD VALUE IF NOT EXISTS 'BUILDER_TEMPLATE';
ALTER TYPE "CmsDocumentKind" ADD VALUE IF NOT EXISTS 'DESIGN_SYSTEM';
ALTER TYPE "CmsDocumentKind" ADD VALUE IF NOT EXISTS 'BUILDER_LIBRARY';
ALTER TYPE "CmsDocumentKind" ADD VALUE IF NOT EXISTS 'SITE_RELEASE';

CREATE TABLE "cms_version_dependencies" (
  "ownerVersionId" TEXT NOT NULL,
  "targetVersionId" TEXT NOT NULL,
  "relation" TEXT NOT NULL,
  CONSTRAINT "cms_version_dependencies_pkey" PRIMARY KEY ("ownerVersionId", "targetVersionId", "relation"),
  CONSTRAINT "cms_dependency_relation" CHECK ("relation" IN ('template', 'design')),
  CONSTRAINT "cms_dependency_no_self" CHECK ("ownerVersionId" <> "targetVersionId"),
  CONSTRAINT "cms_dependency_owner_fkey" FOREIGN KEY ("ownerVersionId") REFERENCES "cms_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "cms_dependency_target_fkey" FOREIGN KEY ("targetVersionId") REFERENCES "cms_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "cms_version_dependencies_targetVersionId_idx" ON "cms_version_dependencies"("targetVersionId");
CREATE TRIGGER cms_dependencies_immutable BEFORE UPDATE OR DELETE ON cms_version_dependencies FOR EACH ROW EXECUTE FUNCTION cms_immutable_record();
