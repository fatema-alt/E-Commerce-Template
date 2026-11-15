CREATE TABLE "cms_save_operations" (
  "kind" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "documentId" TEXT NOT NULL REFERENCES "cms_documents"("id") ON DELETE RESTRICT,
  "versionId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "contentHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("kind", "key", "operationId"),
  FOREIGN KEY ("versionId", "documentId") REFERENCES "cms_versions"("id", "documentId") ON DELETE RESTRICT
);
CREATE FUNCTION cms_save_operation_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'CMS save operations are immutable'; END;
$$;
CREATE TRIGGER cms_save_operation_immutable BEFORE UPDATE OR DELETE ON "cms_save_operations"
FOR EACH ROW EXECUTE FUNCTION cms_save_operation_immutable();

ALTER TABLE "cms_media_assets" ADD COLUMN "caption" TEXT,
  ADD COLUMN "originalFilename" TEXT;
ALTER TABLE "cms_media_assets" ADD CONSTRAINT "cms_media_caption_length" CHECK ("caption" IS NULL OR length("caption") <= 2000),
  ADD CONSTRAINT "cms_media_filename_length" CHECK ("originalFilename" IS NULL OR length("originalFilename") <= 255);
