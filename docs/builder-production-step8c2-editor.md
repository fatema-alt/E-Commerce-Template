# Step 8C.2 — Canonical production draft editor

The production draft editor is available at `/cms/visual/pages/<key>`. Existing
canonical pages opened in the legacy CMS show an explicit Visual Editor link.
A genuinely missing visual page offers explicit creation of an empty local
draft; only Manual Save creates the server record. Legacy documents are never
converted automatically. No publishing, scheduling, autosave, database migration,
Storefront renderer, upload service or new dependency was added. Puck stays 0.24.0.

## Architecture and isolation

`VisualEditor` checks the existing Admin auth context, then loads the Step 8C.1
API. ADMIN/SUPER_ADMIN enforcement remains authoritative in the API. Session or
document-key changes create a separate editor session. Canonical responses and
asset projections are validated before mounting. 404, conflict, permission,
invalid-response and service failures are distinct; only an actual 404 offers
new-draft creation. There is no legacy/demo fallback for failures.

`LabDocumentEditor` supplies the existing 35-widget editing shell, Puck iframe,
inspector, Navigator, nested slots, native drag/duplicate/delete/reorder and
undo/redo. Its optional production adapter adds asynchronous saves and controlled
status/change notifications. Default Lab/page/theme behavior remains independent.
Production mode hides Lab template/media panels, design-storage navigation,
local Restore and temporary server-preview actions. The design hook is disabled
before it accesses storage. Lab route/proxy development protections are unchanged.

The production palette uses the same component presentation definitions, with
persistent media fields replacing URL inputs, including collection records.
There is no second widget renderer or editor replacement. The 21 design-only
commerce/theme placeholders are rejected for production page editing rather than
silently dropped or treated as live commerce. Structured rich text that the
existing adapter cannot represent losslessly remains an explicit load error.

## Identity, styles and media

`editor-document.ts` converts through the existing canonical adapters. Existing
UUIDs remain unchanged. Native Puck-generated `Type-UUID` IDs keep their exact
underlying UUID on canonical conversion; the live Puck tree and history IDs are
not rewritten. Nested descendants follow the same mapping. Unknown IDs, duplicate
canonical IDs, unsupported nodes, depth >12 and >200 nodes are rejected, not
regenerated or discarded. No Puck history/selection/metadata enters saved JSON.

All supported properties, slots, SEO and local/global/inherited bindings survive
round trips. Site design bindings currently render against the shared deterministic
default design; production design persistence/resolution belongs to a later phase.
The editor does not load the per-admin Lab design system or overwrite local styles.

Existing assets from the draft and the production CMS media listing form an
explicit UUID-to-delivery-URL catalog. Required unconfigured media prevents save.
The picker pages through existing assets (100 per page); it adds no upload/delete
backend. Image/video MIME choices are separated. Existing references remain usable
if the media list is temporarily unavailable; server validation still rejects
deleted/unavailable assets at save time.

Editor delivery URLs contain an asset-ID fragment, preserving separate IDs even
when assets share one delivery URL. The fragment never reaches object storage;
canonical documents contain only asset UUIDs and occurrence-specific alt/caption.
An explicit trusted catalog permits configured HTTP API delivery during local
development. Shared presentation helpers permit only that development API's
`/uploads/cms/` media URLs with a valid asset fragment. HTTPS/local document URL
validators remain unchanged; no arbitrary HTTP host, Lab URL or executable scheme
is enabled. Production delivery requires the existing HTTPS/local safe policy.

## Manual saves, conflicts and revisions

`VisualDraftSession` owns revision, dirty/saving/blocked state and the latest
editor data. A manual PUT sends `{content, expectedRevision}` and only acknowledges
the submitted snapshot after a validated server response. Changes made during
the request remain dirty. A single in-flight write is allowed. Canonical dirty
comparison ignores JSON object-key ordering; it does not ignore content changes.
No debounce, autosave, blind retry or operation-idempotency claim exists.

409, uncertain network/acknowledgement errors, permission failures and server
errors retain local edits and block further writes until explicit server reload.
Reload asks before discarding dirty edits. Invalid editable properties/media
can be corrected and manually saved without fabricating a newer revision.
Navigation/before-unload guards protect unsaved local work.

History is paginated through the dedicated versions endpoint. View retrieves the
exact immutable version and renders it locally with the same component config.
Restore requires confirmation, calls `/restore` with the current revision, then
retrieves the exact newly created version before replacing the canvas. A failure
after server acknowledgement blocks retry until reconciliation. Reload/restore
reset Puck selection/history intentionally; ordinary saves do not remount it.
Production server-preview/Storefront rendering is not implemented here. Interactive
canvas and historical previews are client-side editor presentation only.

## Files

New:

- `apps/admin/src/app/cms/visual/pages/[key]/page.tsx`
- `apps/admin/src/components/visual-builder/editor.tsx`, `editor.css`
- `apps/admin/src/components/visual-builder/config.tsx`
- `apps/admin/src/components/visual-builder/editor-document.ts`
- `apps/admin/src/components/visual-builder/visual-api.ts`
- `apps/admin/src/components/visual-builder/persistence.ts`
- `apps/admin/scripts/verify-visual-editor.mjs`
- `apps/admin/scripts/verify-visual-editor-browser.mjs`
- This report.

Extended:

- `components/visual-builder/puck-adapter.ts`: explicit trusted development media boundary.
- `components/builder-lab/editor.tsx`: optional production mode and acknowledged async saves.
- `components/builder-lab/design-client.ts`: storage-disabled hook option.
- `components/builder-lab/{foundation.ts,config.tsx,elements.tsx}`: shared persistent-media presentation support; strict document validators retained.
- `components/cms/cms-workspace.tsx`: canonical-format handoff, legacy editor unchanged for legacy documents.
- Admin `package.json`: dedicated Node/browser verification shortcuts.
- `scripts/verify-builder-lab-browser.mjs`: isolated production fixture mode and explicit CORS methods for fixture PUTs; prior assertions retained.
- `scripts/verify-builder-lab.mjs`: includes the new production Node regressions in the existing runner.
- Root architecture progress document: completion/remaining-work addendum.

All component paths above are under `apps/admin/src/`. Earlier Steps 2A–8C.1
working-tree changes and unrelated user files are retained independently.

## Verification

Production Node regression passes all 35 widget round trips, deterministic nested
IDs, style/SEO preservation, same-URL distinct assets, safe development delivery,
malformed responses, in-flight edits, conflicts/outages and exact restore.
The production native Next browser flow passed with React Compiler annotation
mode: guest/staff denial, loading all 35 widgets, actual persistent image decoding,
manual CAS saves, edits during save, native duplicate/undo/redo, required-media
rejection without a write, media selection, pointer drag into a nested slot,
actual 1280/768/390 iframe widths, explicit conflict reload, historical view and
restore. It asserts unchanged publication, exact restored content, no Lab API
calls and zero Lab storage accesses. Screenshot reviewed from ignored test output.

Initial browser attempts found a zero-height host marker and a missing fixture
CORS PUT allowance, both fixed. New tests also needed a specific application
alert selector (Next supplies a route-announcer alert) and a user-facing required
media error. No existing assertion was removed or suppressed.

Final full-suite/build results are recorded in the completion addendum below.
Browser fixture persistence is in-memory and authenticated through fixture
sessions; it does not prove deployed API/database concurrency. Step 8C.1 remains
the backend HTTP/security regression source. Real isolated PostgreSQL and deployed
proxy/session topology verification remain production rollout gates.

## Run sequentially

```powershell
corepack pnpm --filter admin test:visual-editor
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter admin typecheck
$env:CMS_TEST_DATABASE_URL=''
corepack pnpm --filter api exec vitest run src/cms --no-file-parallelism
corepack pnpm --filter api build
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_HEAP_MB='768'
$env:BUILDER_LAB_LOW_MEMORY='true'
corepack pnpm --filter admin test:visual-editor:browser
corepack pnpm --filter admin test:builder-lab:browser
```

No production template/design manager, live commerce binding, upload or publishing
workflow is enabled. File-video widgets require an existing persistent video asset;
the image-only production uploader is not expanded in this phase. Temporary Lab
files are not imported. Stop after Step 8C.2.

## Completion verification

| Check | Actual result |
| --- | --- |
| Production editor Node regressions | Passed; also included in the existing Lab Node runner |
| Full existing Builder Lab Node regression | Passed, including theme/design/library/media and both adapters |
| Canonical package tests | All 5 test groups passed |
| Production editor native Next browser flow | Passed, exit 0; final assertions include unchanged widget properties/styles/media/SEO |
| Full existing Lab native Next browser flow | Passed, exit 0, including all 25 expanded-widget lifecycle tests and Theme/Design/Library/Media flows |
| Admin typecheck | Passed |
| Focused new/shared editor and script ESLint | Passed |
| Fresh Admin production webpack build | Passed compilation, TypeScript and static generation; includes `/cms/visual/pages/[key]` |
| Lab production isolation smoke | Passed against this fresh Step 8C.2 build, rather than the historical Step 2B build |
| Backend CMS regression | 67 passed, 11 database-dependent skipped |
| API build and build-config typecheck | Passed |
| Full API typecheck diagnostic | Retains existing cross-root TS6059 errors from hero-slides.spec.ts and Storefront imports |

One initial full Lab browser attempt timed out waiting for scheduled navigation
after a delete click; no page JavaScript exception was recorded. An unchanged
rerun passed the entire flow. No original assertions or diagnostic reporting
were removed. Provider iframes emitted encrypted-media policy warnings; external
provider playback is not asserted by the isolated fixture tests. The existing
local image/MP4 upload and native preview checks passed.

Checks ran sequentially. The fresh build used `.next-builder-lab-build`, a bounded
896 MB heap, opt-in low-memory settings and one static worker. The normal `.next`
development output, Windows pagefile and user applications were not changed.
No production-ready deployment/database concurrency claim is made from these
fixture checks. No later phase started.

Fresh build command used:

```powershell
$env:NODE_OPTIONS='--max-old-space-size=896 --max-semi-space-size=2'
$env:BUILDER_LAB_LOW_MEMORY='true'
$env:BUILDER_LAB_REACT_COMPILER='true'
$env:CIRCLE_NODE_TOTAL='2'
$env:NEXT_DIST_DIR='.next-builder-lab-build'
corepack pnpm --filter admin exec next build --webpack
corepack pnpm --filter admin test:builder-lab:production
```
