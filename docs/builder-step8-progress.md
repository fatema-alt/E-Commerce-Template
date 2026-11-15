# Remaining Step 8 — implementation progress

The historical notes below are superseded by
[the current implementation report](builder-step8-integration.md),
[exact source inventory](builder-step8-files.md) and
[deployment requirements](builder-step8-deployment.md). They are retained as
verification history, not the current unfinished-feature list.

Status: **incomplete**. This is not a completion or production-readiness report.
Steps 8C.3–8H have not all been implemented. Existing Step 8C.2 and Lab protections
remain in place. No production database/content/publication was modified. One
additive site-release migration was created and applied only to a disposable test
database. Local renderer workspace dependencies reuse existing package versions.

## Implemented in this increment

- Production draft toolbar uploads images using the existing authenticated CMS
  multipart endpoint. Successful assets enter the persistent inspector catalog;
  uploading does not save or publish a page. JPG/PNG/WebP client bounds supplement
  existing server decoding/re-encoding and 5 MB bounds. Uncertain upload outcomes
  require checking the library rather than automatic retry.
- CMS deletion rejects **every retained immutable version reference**, including
  drafts, schedules and historical rollback versions. This intentionally tightens
  the former live-publication-only deletion policy. Removing an image from a new
  draft does not make a referenced historical object eligible for deletion.
- Save/publish asset checks and deletion share sorted advisory asset locks. The
  serializable save path additionally locks asset rows to reject a snapshot that
  predates deletion. This design still requires real PostgreSQL race testing.
- Canonical save/restore and dedicated reads check persisted MIME capabilities:
  image fields accept JPEG/PNG/WebP; file-video source accepts MP4. Nested collection
  media is checked. Legacy JSON does not acquire these canonical-only MIME rules.
- `PATCH /api/v1/admin/cms/media/:id` supports strictly bounded `altText` only,
  ADMIN/SUPER_ADMIN and existing global CSRF/session enforcement. Metadata changes
  do not rewrite immutable document occurrence overrides. Caption remains an
  occurrence property; no new database caption column was added.
- Physical cleanup failures after soft deletion are logged without storage
  exception details. A durable retry ledger and cleanup worker are still absent;
  this does not claim guaranteed object cleanup.

## Exact files changed in this increment

New:

- `apps/admin/src/components/visual-builder/media-upload.tsx`
- `apps/api/src/cms/cms-asset-capabilities.ts`
- `apps/api/src/cms/cms-media-safety.spec.ts`
- `docs/builder-step8-progress.md`

Extended (preserving all pre-existing working-tree changes):

- `apps/admin/src/components/visual-builder/editor.tsx`
- `apps/admin/scripts/verify-visual-editor-browser.mjs`
- `apps/api/src/cms/cms-media.controller.ts`
- `apps/api/src/cms/cms.service.ts`
- `apps/api/src/cms/cms-visual.service.ts`
- `apps/api/src/cms/cms-visual.spec.ts`

## Verification so far

- CMS suite: 79 passed, 11 database-dependent skipped before the final row-lock
  addition; final verification below must distinguish that later source change.
- Contract: all five test groups passed.
- Existing Lab Node regressions passed, including all earlier page/theme/design/
  library/media and canonical/production adapters.
- Production-editor native browser passed, including the new real file-input
  multipart fixture upload, credentials/CSRF, unchanged page version count and all
  previous editor assertions. The API upload tests separately use Sharp decoding,
  re-encoding metadata, malformed image rejection and compensation fault injection.
- Admin typecheck and focused Admin ESLint passed.
- API build, build-config typecheck and focused Oxlint passed before the final
  row-lock addition; a final run is required for that addition.
- `prisma validate` passed. This validates the existing schema, not a deployed
  migration history, database constraint installation or a migration rollout.
- Initial sandboxed test workers failed with spawn EPERM. The same suites ran
  successfully with child-process permission; no assertion was removed.
- Expected negative tests emit the default parser's HTTP 413 log and the injected
  storage cleanup failure log. These are asserted behaviors, not hidden failures.

## Later verified milestones (supersede earlier progress above)

- `packages/visual-renderer/` now owns the shared 35-widget presentation. Admin
  compatibility re-exports preserve the Lab imports. Its canonical public renderer
  has no runtime Puck or Admin dependency, preserves nested slots and IDs, supports
  safe marked-run AST directly and validates design tokens. Node/SSR/bundle-boundary
  tests pass. Puck remains 0.24.0 as an editor/type-development dependency.
- Storefront dual readers accept canonical and legacy PAGE documents separately.
  `CmsPageContent` dispatches them without conversion. Published site context uses
  no-store requests and request-scoped memoization, never latest drafts.
- `CMS_VISUAL_PAGES_ENABLED=true` explicitly enables exact-version page publication,
  rollback and scheduling through the existing transaction engine. Default remains
  off. Dedicated lifecycle endpoints require SUPER_ADMIN. Production editor adds
  guarded controls, CAS/error reconciliation and immutable-version preview.
- Native saved page/template previews are authenticated under `/api/v1/cms/`;
  proxy and server page independently recheck the existing backend session. They
  use no Lab memory token or storage. Guest/staff denial, no-store/noindex and real
  RSC rendering passed the production-editor browser flow.
- Global design-token validation moved into the framework-neutral contract package.
  Template/design/release contracts and deterministic finite conditions have seven
  passing contract test groups. Fixture placeholders remain rejected in production.
- Additive migration `20261114160000_visual_site_release` adds four document kinds
  and immutable `CmsVersionDependency` rows. No existing immutable row is rewritten.
  The API hides new kinds from default legacy listings and denies generic public
  reads. Old read permissions are preserved for legacy content.
- `CmsSiteService` performs atomic pinned dependency publication/rollback, revision
  checks, sorted locks, scheduled release dispatch and approved-catalog resource
  checks. Generic independent managed-template/design publication is blocked.
  The CLI scheduled publisher now registers the same coordinator.
- Five new real PostgreSQL/site HTTP tests passed: dependency immutability,
  atomic release rollback, duplicate publication race, exact scheduled dependencies,
  RBAC/CSRF/413 and restore without publication. Earlier full CMS+visual DB suite
  passed 95/95 before these five site tests; a final combined run remains necessary.
- Framework-native parallel Storefront header/footer slots avoid untrusted pathname
  headers; catch-all/default routes avoid retaining stale chrome on soft navigation.
  Cart/checkout/account/order chrome remains native in this rollout. A fresh build
  passed after adding the required implicit `children` default for Next 16 strict
  slot matching. No loose-matching or TypeScript check was disabled.
- Production Site Manager UI was added at `/cms/visual/site`, reusing the existing
  editor and design controls with revision-protected API persistence. It still
  needs its dedicated browser verification and final production builds. These UI
  additions are not claimed verified by older browser/build runs.

## Infrastructure and unfinished implementation

### Continuation verification (not a final completion report)

- Registry 2 adds closed live-commerce/site bindings independently of registry 1.
  All 19 new adapter round trips and eight canonical test groups pass. Publication
  checks real public-resource availability and rejects incompatible current-route
  bindings. Prices and inventory are never editable document properties.
- Storefront live bindings use public catalog/review DTOs and the existing native
  ProductPurchase controls. Variant sales now project the existing checkout sale
  window correctly, independently of a parent sale; compare-at uses the actual
  catalog field with the old regular-price fallback. Catalog regression: 22 passed
  against isolated PostgreSQL. The editing previews and full browser matrix for
  these new bindings are still incomplete.
- Withdrawn visual pages return a controlled 410 from the API and a not-found
  boundary on the Storefront. Genuinely absent and legacy PAGE behavior is retained.
- Additive migration `20261114180000_cms_operational_workers` adds durable media
  cleanup jobs and consumer checkpoints. No existing rows are rewritten. Deletion
  records the job atomically with its tombstone; a bounded retry worker preserves
  retained assets. CMS orphan inspection remains dry-run unless `--apply` is used.
- The optional cache worker signs committed publication events and advances its
  checkpoint only after successful Storefront invalidation. The endpoint enforces
  bounded bodies, HMAC/timestamp checks, bounded per-process replay deduplication
  and rate limiting. CMS data reads remain no-store; this is not a catalog cache.
- All 24 migrations applied to newly created disposable PostgreSQL databases.
  Combined CMS/catalog-projection checks passed 119/119 with no skips. Three
  additional real operational tests passed for checkpoint failure/retry, competing
  workers, cleanup races and database checks. These results do not verify deployment.
- A dedicated persistent-image Media Manager and release-history rollback action
  are implemented; their final UI/browser verification is pending. Production
  video upload remains blocked by absent decoder/probe infrastructure.
- Broader Orders verification against a separate disposable PostgreSQL database:
  37 passed, one failed. `orders.integration.spec.ts` expects the duplicate-payment
  rejection message to include `duplicate`; existing implementation rejects the
  already processed claim earlier with `The payment claim is no longer pending
  or the amount does not match`. Neither Order source nor that assertion was
  changed. This failure remains visible and is not claimed fixed.
- The API production build and focused Admin lint passed after the operational
  workers were added. Final browser/build results still need recording against
  the final source. All disposable databases were removed and Docker restored to
  its original stopped state before native browser checks.

The initially stopped Docker engine was started. A memory-bounded disposable
PostgreSQL container `commerce-cms-step8-isolated`, with tmpfs and no project or
production volume, was used on localhost port 4535. All 22 existing migrations
and the new additive migration applied successfully. The temporary database was
removed, and the engine was returned to its original stopped state before heavy
builds. Docker restart policies also started existing containers when the engine
started; none of their databases were used or modified. `ffmpeg`, `ffprobe` and
`psql` are not on PATH. Production video processing remains unverified/unimplemented.

Still unfinished: real commerce widget bindings and pricing-projection parity,
production video processing and durable cleanup jobs, publication-feed cache
worker, dedicated Site Manager browser tests, end-to-end real API/Admin/Storefront
journeys and final builds/security/deployment verification. Production feature
flags were not enabled in project environment files. No fake fixture commerce was
promoted into production. No production-readiness or full Step 8 completion claim
is made by this progress document.

Before deployment: finish those implementations; review additive migrations;
validate them against an isolated PostgreSQL database and backup/restore drill;
test save/delete/publish/restore/schedule races and constraints; configure trusted
HTTPS media origins, session/proxy topology, storage and worker credentials; run
fresh Admin/Storefront production builds, security and published-only browser
journeys. No live production action was authorized by this progress report.
