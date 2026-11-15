# Step 8C.1 — Dedicated Visual CMS Draft API

Implemented only the manual draft API. No database/schema migration, autosave,
production editor, Storefront renderer, upload backend, publishing or scheduling
was enabled. Puck, dependencies, Lab storage and development guards are unchanged.

## API

Base: `/api/v1/admin/cms/visual/pages/:key`. All operations require a current
ADMIN/SUPER_ADMIN session through the existing authoritative AdminGuard.
Mutations require the existing CSRF header and allowed origin/site context.
Resources follow the repository's shared single-store authorization model;
createdBy/uploadedBy are attribution, not per-user tenant ownership.

| Method / suffix | Request and response |
| --- | --- |
| GET (base) | Validated canonical content, revision, latest-version metadata, publication summary, resolved asset projection and disabled live capabilities |
| PUT `/draft` | `{content, expectedRevision}`; returns documentId, revision, versionId, version and contentHash |
| GET `/versions?page=1&limit=25` | Immutable metadata only; page bounded to 1,000,000, limit to 100 |
| GET `/versions/:version` | Exact same-document version, validated content and available assets |
| POST `/restore` | `{sourceVersion, expectedRevision}`; creates a new immutable draft and returns save metadata |

Only the documented body fields are accepted. Numeric revisions/versions must
be bounded safe integers; query values must be decimal positive integers, not
exponent notation or repeated parameter arrays. operationId, autosave reason
and arbitrary actor/tenant fields are unsupported and rejected.

PUT returns 200, restore returns 201. Missing documents/versions return 404;
revision/cross-format conflicts return 409; invalid canonical content, assets,
keys and request fields return 400. Oversized raw JSON requests return 413.
Responses under the visual prefix, including errors, use no-store.

## Reused persistence and safety

`CmsVisualService` uses existing PAGE records and immutable CmsVersion JSON.
Reads use repeatable-read snapshots, validate canonical content and project only
needed metadata/assets. No storage keys or uploader metadata are exposed by the
new asset projection. Invalid/future formats fail explicitly, without falling
back to legacy templates or discarding nodes. History is paginated metadata;
individual content is validated on load/exact retrieval.

Save delegates to `CmsService.draft`: serializable transaction, existing advisory
document lock, revision CAS, immutable version/hash, asset references and audit.
Revision 0 creates a genuinely absent document; stale writes cannot overwrite
newer snapshots. Latest and published format guards remain in force.

Restore looks up the source version by the locked document ID inside that same
transaction, validates it and its assets, then follows the normal draft pipeline.
It records DRAFT_SAVED audit metadata `{reason: 'restore', sourceVersion}`.
Publication pointer, state and scheduled version/time/actor are never changed.
There is no publish, live rollback or schedule operation on the new surface.
Existing Step 8B visual publication/scheduling blocks remain active.

Visual route-key validation denies native Storefront/admin/API/system route
collisions. It is also applied in the shared draft service for canonical PAGE
writes, preventing a generic-route bypass; legacy key policy is unchanged.
Canonical media assets must resolve to safe persistent URLs and thumbnails;
temporary Lab URLs are rejected on save/restore and dedicated reads. No media
files are fetched, imported or uploaded by this API.

Generic CMS inspect/version/history/event routes now check ADMIN/SUPER_ADMIN
when the target contains visual content, preventing those older routes from
bypassing the new read authorization. Legacy content retains its existing read
rules, schema, limits, save lifecycle and publication behavior. Generic lists
still expose their previous document metadata projection.

## Bounded HTTP parsing

`installVisualBodyParser` is installed before Nest initializes its default
parsers. Only `/api/v1/admin/cms/visual` receives a 220,000-byte JSON transport
limit; the canonical document still has its separate 200,000 UTF-8-byte limit.
Whitespace/escaping/envelope overhead can exhaust transport capacity independently.
Compression is disabled for this parser. Streaming byte accounting covers
ordinary Content-Length and chunked transfers.

An explicit `visualJson` wrapper is necessary: this installed Nest version
detects prior parsers by function name, even when path-mounted. Mounting a raw
`jsonParser` would cause it to skip default global JSON parsing. Regression
tests verify both a valid visual request above 100 KB and the unchanged 100 KB
default limit on an unrelated fixture route. Parser errors are mapped to a
controlled visual 413 response without changing unrelated route error handling.

## Files

New:

- `apps/api/src/cms/cms-visual.controller.ts`: dedicated authorized routes.
- `apps/api/src/cms/cms-visual.dto.ts`: exact request parsers, integer and reserved-key validation.
- `apps/api/src/cms/cms-visual.service.ts`: validated projections, snapshots and lifecycle delegation.
- `apps/api/src/cms/cms-visual-body.ts`: bounded scoped HTTP parser.
- `apps/api/src/cms/cms-visual.spec.ts`: service and real HTTP regressions.
- This report.

Extended:

- `apps/api/src/cms/cms.service.ts`: locked restore-as-draft option, canonical asset/key safety.
- `apps/api/src/cms/cms.controller.ts`: canonical-only read permission checks on older routes.
- `apps/api/src/cms/cms.module.ts`: controller/provider registration.
- `apps/api/src/main.ts`: scoped parser registration.
- `docs/builder-production-integration-plan.md`: implementation status addendum.

Earlier uncommitted Steps 2A–8B work and unrelated user edits are retained.

## Verification

Checks run sequentially, not with concurrent Next/browser/typecheck workers:

| Check | Result |
| --- | --- |
| Dedicated API service/HTTP regressions | 8 passed |
| Full CMS suite | 67 passed, 11 database-dependent skipped |
| Canonical contract | All 5 test groups passed |
| Existing Builder Lab Node regression | Passed, including page/theme/design/library/media/adapters |
| API `nest build` | Passed |
| Admin typecheck | Passed |
| API `tsconfig.build.json` typecheck | Passed |
| Focused API Oxlint | Passed |
| Full API typecheck | Existing cross-root TS6059 errors from hero-slides.spec.ts/Storefront imports; no new source/test errors in the final check |

The new matrix verifies immutable snapshots/exact retrieval, paginated metadata,
same-document lookup, unavailable/temporary assets, reserved keys, both format
guards, stale save/restore races, restore with unchanged publication/schedule,
session/role/CSRF negatives, legacy read compatibility, unknown body fields,
malformed JSON, separate contract/transport limits, ordinary and chunked 413.
The unrelated default-parser 413 probe emits Nest's expected PayloadTooLargeError
log; it is an asserted HTTP result, not a failed test or suppressed diagnostic.

The database URL was explicitly cleared for tests. No migration-running CMS
wrapper was invoked. Transaction tests use an in-memory transactional fixture;
HTTP tests use real Nest controllers/guard/parser with fixture sessions and
persistence. They do not prove deployed PostgreSQL constraints/advisory-lock
behavior. No production API/session/database or published content was touched.

No browser suite or Next production build was rerun: no editor/Storefront code
changed, and the affected behavior was tested through real HTTP. API production
compilation was run. Existing unrelated Storefront/Admin lint and browser baseline
failures were not rewritten or claimed fixed.

## Remaining boundaries

Manual saves are not operation-idempotent; uncertain network outcomes require
reloading/reconciling the server revision instead of blind retry. Autosave and
durable retry infrastructure remain deferred. Real isolated PostgreSQL concurrency
and deployment HTTP/proxy verification are required before production-readiness
claims. Media delete/publish concurrency/retention, production MIME-by-widget
capabilities, durable previews, design resolution, fixture promotion and the
production editor/renderer remain their later phases.

Reproduce from the repository root, sequentially:

```powershell
$env:CMS_TEST_DATABASE_URL=''
corepack pnpm --filter api exec vitest run src/cms --no-file-parallelism
corepack pnpm --filter @commerce/visual-document test
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter api build
corepack pnpm --filter admin typecheck
corepack pnpm --filter api exec tsc --noEmit -p tsconfig.build.json
corepack pnpm --filter api exec oxlint src/cms/cms-visual*.ts src/cms/cms.service.ts src/cms/cms.controller.ts src/cms/cms.module.ts src/main.ts
# Diagnostic: retains the known TS6059 baseline
corepack pnpm --filter api exec tsc --noEmit
```

Step 8C.1 stops here. No editor, autosave, schema or publishing phase starts.
