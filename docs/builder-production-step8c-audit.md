# Step 8C — Phase 0 audit and implementation roadmap

Status: source audit only, 2026-11-14. No application source, dependency,
database, media object or publication was changed. Only this report and an
audit-status addendum in `builder-production-integration-plan.md` were written.
No tests/builds were rerun, servers started, migrations executed or deployed
database inspected. Earlier Step 8B test results remain historical evidence.

## 1. Verified current architecture

### Canonical contract and adapter

`packages/visual-document/index.ts` defines PAGE format `ds-mart-page`, schema 2,
registry 1. `registry.ts` declares 35 normal widgets and 21 design-only theme
placeholders. `validation.ts:validateVisualDocument` validates a cloned tree,
UUID uniqueness, exact properties/slots, nesting, safe styles/URLs, structured
rich text and asset UUIDs. Limits are 200 nodes, depth 12, 200,000 UTF-8 bytes,
20 records per collection / 400 total and 5,000 characters per ordinary text.
The contract does not contain production template assignments, global design
documents or commerce bindings. `design.source=site` declares intent, not a
currently implemented persistent site-design resolver.

`migrations.ts` validates the current canonical version, rejects unknown
versions, delegates legacy validation without converting it, and recognizes an
explicit Lab v1 import envelope. No storage is read automatically. Package
exports use generated `runtime/` JavaScript/declarations, so source/distribution
consistency remains a build requirement.

`apps/admin/src/components/visual-builder/puck-adapter.ts` provides
`puckToCanonical`, `canonicalToPuck` and `importLabV1`. It preserves supported
UUIDs, nested slots and local/global/inherited bindings. It rejects unsupported
nodes/properties, editor metadata and populated legacy zones. Asset conversion
requires supplied mapping/resolver functions. Rich-text shapes that cannot
round-trip through the current markup editor fail explicitly.

### Existing production persistence and lifecycle

`apps/api/prisma/schema.prisma` already has `CmsDocument`, `CmsVersion`,
`CmsAuditEvent`, `CmsPublicationEvent`, `CmsMediaAsset`, `CmsAssetReference`.
Documents are unique by kind/key. Latest immutable version is the effective
draft; the published pointer can independently retain an older version. There
is no tenant field, save-operation ledger or preview-session model.

`apps/api/src/cms/cms.service.ts:CmsService` reuses serializable transactions,
document advisory locks, revision CAS, version allocation, hashes and asset
references. `draft` protects both latest and published formats. `publish`,
`schedule`, `publishDue` invoke `assertCmsPublishable`, which currently blocks
all visual PAGE publication/scheduling. Legacy publication remains operational.
`CmsScheduler` runs the existing due publisher once per minute.

`cms-validation.ts:validateCmsContent` supports legacy PAGE and canonical PAGE
separately. Missing format means legacy. `cms-schema.ts:VISUAL_PAGE_CONTRACT`
declares publishing disabled; the existing controller's schema response still
exposes the legacy schema, not a dedicated visual capability API.

`CmsService.inspect` and `version` return stored content without applying the
canonical validator on load. `draft` has no operationId/retry deduplication and
does not skip unchanged hashes. Each committed save creates another version.
`CmsAdminController` has generic draft/history/version APIs, but no dedicated
visual load/save/restore API. Its rollback endpoint calls `publish` and changes
the live pointer; it must not be reused as Restore to Draft.

The existing publishing-guards migration defines immutable version/audit/feed
triggers and same-document publication/schedule foreign keys. These are source
definitions, not proof of applied production constraints.

### Editor, authentication and preview

`components/builder-lab/editor.tsx:LabDocumentEditor` contains the reusable Puck
editing experience, real iframe preview, palette, navigator and inspectors.
It is still coupled to `useSavedDesign`, Lab library/media panels and temporary
preview endpoints. `LabEditorOptions.onSave` returns void; `LabWorkspace.save`
marks content saved immediately after that callback. An asynchronous server
save adapter cannot safely use this contract unchanged.

`components/cms/cms-workspace.tsx:CmsWorkspace` remains the legacy editor. It
assumes `content.sections`, loads legacy templates and restores history into
local dirty state. There is no visual-format handoff UI. Backend guards prevent
cross-format commits, but the old UI can still present an inappropriate editor.

`auth/auth.guard.ts:AdminGuard` checks authoritative sessions and optional role
metadata, requires `X-Commerce-Admin: 1` for writes and validates origins/site
context. `AuthService.session` rejects inactive/revoked/expired sessions.
Existing generic CMS reads have no explicit ADMIN/SUPER_ADMIN role restriction;
new visual reads must declare it. `authenticated-fetch.ts` already supplies
credentials and the mutation header.

The session cookie path is `/api/v1` (`auth.controller.ts`). A production editor
page outside this path must not assume its Server Component can read the cookie.
Use an authenticated API boundary and do not widen the cookie casually.
`builder-lab-server.ts` preview tokens are owner-bound process-memory entries;
they are not durable production preview infrastructure. `proxy.ts` and the Lab
route guards still deny Lab paths outside development and must remain intact.

### Persistent media and Storefront

`cms-media.controller.ts:CmsMediaController.upload` already writes persistent
image assets with stable UUIDs and uploader attribution. `prepareImage` validates
JPG/PNG/WebP signatures/dimensions/size, strips metadata and creates WebP plus
thumbnail. `LocalMediaStorage` and `S3MediaStorage` provide delivery/storage and
compensating deletion. There is no production video storage/probing lifecycle.

`CmsMediaController.remove` only protects currently published direct references;
it can remove draft/scheduled/historical assets, has no shared asset lock with
publication, and suppresses storage cleanup errors. `cleanup-media.ts` only
scans product/category scopes. Caption, original filename, duration, processing
state and durable cleanup jobs are absent from the media model. Uploader ID is
audit attribution, not tenant ownership. Assets currently have public URLs even
when only a draft references them.

`apps/storefront/src/lib/cms.ts:published` requires PAGE `sections`, so canonical
PAGE output is not yet supported. `CmsSections` is the legacy renderer. There
is no `packages/visual-renderer/` or production canonical render context. Current
CMS fetches use no-store and request memoization; no publication-feed consumer
or revalidation worker is implemented. Keep visual publishing blocked until a
compatible public reader, capability validation and rollout gates exist.

## 2. Completed versus missing

| Capability | Current status |
| --- | --- |
| Canonical contract, validation, explicit adapters | Implemented; adapter remains offline from production UI |
| Immutable revisions, revision CAS, legacy publication | Implemented infrastructure to reuse |
| Cross-format guards and visual publication block | Implemented; preserve in first implementation phase |
| Dedicated visual load/create/save/restore API | Missing |
| Async save state, conflict UI, autosave/retry idempotency | Missing |
| Production media UUID mapping/picker | Missing integration; persistent image backend exists |
| Video processing, reliable cleanup and retained-media protection | Missing |
| Durable authenticated preview and shared canonical renderer | Missing |
| Persistent design/template/release composition | Missing; Lab equivalents remain isolated |
| Production verification | Incomplete; no fresh build or real DB concurrency proof from Step 8B |

## 3. Important integration risks and decisions

1. **Puck IDs do not automatically satisfy canonical UUIDs.** Installed Puck
   `dist/index.js:generateId` creates `Type-UUID` values. Native insertion and
   `duplicateAction` use it for descendants. The Lab's custom add actions supply
   UUIDs, but native palette/duplicate paths are not globally normalized.
   `puckToCanonical` rejects prefixed IDs. Add stable editor-to-canonical identity
   handling for every insertion/duplicate path; do not regenerate IDs on each
   save or weaken the permanent UUID contract. Test native pointer drag,
   duplication, nested descendants, undo/redo and reload together.
2. **Save acknowledgement must be asynchronous and edit-specific.** Extract a
   production shell with a Promise-based persistence interface. Only mark the
   submitted snapshot saved after success; edits made in flight remain dirty.
   On 409 stop autosave, retain edits and offer explicit reload/compare/rebase.
3. **Default media props are not persistent assets.** The Lab palette/starters
   contain sample URLs. Do not fabricate asset IDs or server-fetch arbitrary
   URLs. New production media widgets need an unconfigured editor state and
   explicit asset selection; canonical saves either require valid assets or a
   separately versioned nullable policy. Keep required-media validation intact.
4. **Load validation is mandatory.** Validate draft/version/asset projections on
   reads as well as writes. Fail with an unsupported/corrupt-document state;
   do not drop nodes or load the legacy homepage template as fallback.
5. **Ownership is single-store, not per-uploader tenancy.** Explicitly scope all
   new endpoints to authorized store admins. If per-user private documents or
   multi-store isolation is required, obtain a separate ownership schema design.
6. **Transport size is separate from contract size.** `main.ts` does not install
   an explicit visual request limit. Configure a bounded dedicated parser before
   the default parser and allow envelope overhead while retaining the 200,000
   byte document limit. Test actual HTTP 413 behavior; do not globally relax
   unrelated commerce routes.
7. **Production component capability is narrower than the contract.** Reject
   design-only fixture nodes for production-page editing/publication. Retain
   their Lab/theme import compatibility. No placeholder price/stock/add-to-cart
   label becomes a commerce component through renaming.
8. **Global token references need an authoritative resolver.** Never read the
   Lab's per-admin design localStorage in production. Until persistent designs
   exist, use a documented deterministic default design with explicit handling
   of unsupported/custom token references, not silent style substitution.
9. **Reserved route keys need stronger policy.** `validateCmsKey` checks syntax,
   not collision with cart, checkout, account, API and other static routes.
10. **Database/storage failures need reconciliation.** Idempotent saves, asset
    deletion locks, cleanup retries and session revocation are acceptance gates,
    not assumptions established by mocked transaction tests.

## 4. Proposed API contracts — not implemented

All paths below are relative to `/api/v1/admin/cms/visual`, explicitly restricted
to ADMIN/SUPER_ADMIN for editing and SUPER_ADMIN for later live actions.

| Operation | Proposed contract |
| --- | --- |
| `GET /pages/:key` | Validated canonical content, document revision, exact latest/published version summaries, asset projection and capabilities |
| `PUT /pages/:key/draft` | `{content, expectedRevision, operationId, reason}`; revision 0 only creates a genuinely missing PAGE |
| `GET /pages/:key/versions` | Paginated immutable version metadata |
| `GET /pages/:key/versions/:version` | Validated exact version scoped to that document |
| `POST /pages/:key/restore` | `{sourceVersion, expectedRevision, operationId}`; creates a new draft, leaves publication unchanged |
| `POST /pages/:key/preview-sessions` | Exact saved version/context, short expiry and authoritative session binding; later bounded phase |

Save returns documentId, revision, versionId, version and canonical contentHash.
409 distinguishes revision/format/idempotency conflicts; 413 is oversized
transport; invalid canonical content is a validation error. Reused operationId
must match actor and canonical request hash. Do not assume existing audit JSON
alone provides a transactional unique operation ledger.

Legacy endpoints retain their current contracts, with explicit writer-format
protection so a legacy request cannot create or replace a visual document by
mistake. The dedicated visual route requires visual format. No automatic legacy
conversion, implicit publication or live rollback is introduced.

## 5. Database proposal

**No new content table/JSON column is needed** for manual visual drafts, history,
revision CAS or restore-as-new-version. Existing PAGE/CmsVersion is sufficient.

For production autosave with reliable timeout retries, recommend an additive
`CmsSaveOperation`: documentId, operationId, actorId, requestHash,
resultVersionId and resultingRevision, unique(documentId, operationId), with
same-document constraints/indexes and lifecycle retention specified. This is a
proposal requiring explicit schema approval; no migration is created here.
Keep autosave disabled until durable retry semantics are verified, or implement
an independently reviewed transactionally safe equivalent first.

Durable `CmsPreviewSession` (hashed opaque token/session/version/context/expiry)
or an approved durable store is needed before production shareable previews.
Media metadata/processing and a durable job/cleanup ledger need a later approved
additive migration. Template/design/library/release kinds and dependency records
belong to later release integration, not the initial page draft pilot.

## 6. Bounded implementation roadmap and exact files

All new paths in this table are proposed, not created source files.

| Phase | Files | Acceptance gate |
| --- | --- | --- |
| 8C.1 Dedicated draft service/API | New `apps/api/src/cms/cms-visual.controller.ts`, `cms-visual.dto.ts`, `cms-visual.service.ts`, `cms-visual.spec.ts`; extend `cms.module.ts`, `cms.service.ts`, `cms-validation.ts`, `main.ts` | Authorized validated load/save/history/restore, revision/format conflicts, reserved keys, body limits, no live pointer changes; real isolated PostgreSQL concurrency tests |
| 8C.2 Production editor shell | New `apps/admin/src/app/cms/visual/pages/[key]/page.tsx`; new `components/visual-builder/{editor.tsx,persistence.ts,visual-api.ts,editor-identity.ts}`; extend `puck-adapter.ts`, legacy `cms-workspace.tsx`/`cms-api.ts`; extract shared presentation from Lab only where necessary | Async save and conflict states, native drag/duplicate UUID stability, undo/redo, media configuration, no Lab storage/endpoints, legacy visual-document handoff |
| 8C.3 Persistent image integration | Extend `cms-media.controller.ts`, `CmsService.assets`, `media-storage.service.ts`, `s3-media-storage.service.ts`, `scripts/cleanup-media.ts`; new production asset picker/resolver | MIME compatibility by field, shared-store roles, all retained-reference protection, delete/publish races, compensating cleanup and explicit import mapping |
| 8C.4 Durable retry/autosave | Approved schema/Prisma migration only after exact review; persistence adapter and service updates | Same-operation retries, hash/actor mismatch rejection, single in-flight save, unchanged hash suppression, offline/conflict handling |
| 8C.5 Shared rendering and secure preview | New `packages/visual-renderer/`; proposed preview service/session storage and authenticated Admin `/api/v1` preview surface | Canonical native SSR/client interactivity, 35-widget capabilities, no fixtures as commerce, session revocation/expiry/owner negatives, no draft leakage |
| 8C.6 Video readiness | Storage extensions, new `apps/api/src/media/video-processing.service.ts`, approved processing/job schema | Quarantine, bounded probe/decode, H.264/AAC policy, ready-only assets, failed-job cleanup; no use of Lab RAM storage |
| Later Storefront/publish gate | Extend `apps/storefront/src/lib/cms.ts`, `app/[key]/page.tsx`, `app/page.tsx`; add `components/visual-page.tsx`; service capability gates | Dual readers first, published-only dispatch, metadata/SEO/empty/missing/outage behavior, fresh production build and rollback drill before enabling manual visual publish |

Keep `components/cms/visual-homepage-builder.tsx`, existing page routes and Lab
proxy protections operational. Do not expose a production route by removing
Lab development guards. Persistent templates/global designs and dynamic commerce
remain later approved phases, as in Step 8A.

### Recommended first implementation phase

Approve **8C.1 only: dedicated manual visual draft API**, with publication and
scheduling still disabled. Add regression tests before changing behavior.
Start without autosave or schema changes: manual saves use CAS, do not blindly
retry uncertain commits, and report ambiguous network outcomes explicitly.
Finalize the durable operation-ledger design before advertising retry-safe
autosave. Run API build, Admin typecheck, focused API/contract/Lab tests
sequentially; add real PostgreSQL tests against a separately configured isolated
test database, never through a wrapper that migrates production.

## 7. Migration, rollout and verification decisions

- Use new/explicit visual PAGE keys first. Existing legacy versions and hashes
  remain immutable. Cross-format conversion is a later explicit reviewed action.
- Old CMS displays a visual-editor badge/link instead of interpreting canonical
  content as an empty legacy page. Server guards remain authoritative.
- Upload originals through production validation and map source references to
  persistent asset IDs. Expired Lab bytes require re-upload; never fetch Lab URLs
  from a production server or reuse temporary URLs as permanent assets.
- Keep visual publication, rollback-to-live and schedules blocked until the
  public dual reader and complete media/rendering capabilities are deployed.
- Retain known legacy versions/settings and dual readers for rollback. Do not
  drop schema/history/media or turn off the only compatible renderer for a live
  format. Publication remains an explicit SUPER_ADMIN action in a later phase.
- All builds/typechecks/browser workers run sequentially on the 8 GB machine.
  Existing Step 8B Node/browser passes are recorded in its report; they were not
  rerun here. Full API typecheck's historical cross-root TS6059 issue remains a
  separately recorded baseline, not a suppressed test.
- A fresh production build, actual HTTP/RBAC/CSRF/413 tests, isolated database
  races/constraints, legacy homepage regression and secure preview tests are
  required before claiming production readiness.

Implementation is pending approval. This Phase 0 audit does not authorize a
database migration, production upload, conversion or publication action.
