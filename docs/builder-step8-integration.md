# Remaining Step 8 — production integration

Implementation is opt-in. No production database, published document, session,
media object or environment file was changed. Puck remains **0.24.0**. Earlier
Steps 2A–8C.2 and unrelated working-tree edits are retained. This report supersedes
the unfinished lists in `builder-step8-progress.md`.

## Implemented phases

| Area | Implemented behavior |
| --- | --- |
| 8C.3 lifecycle | SUPER_ADMIN exact-version publish, rollback, schedule, cancel and withdrawal; revision CAS, immutable history, actor revalidation and publication events |
| 8D persistent images | Existing decoded/re-encoded production uploader, production media picker/manager, alt metadata, widget MIME checks, retained-version deletion protection and durable cleanup retries |
| 8E public rendering | Shared canonical renderer, legacy/visual PAGE dispatch, published-only reads, intentionally empty documents, SEO, authenticated exact-version previews and real HTTP withdrawal status |
| 8F designs/templates | Production template and Global Design managers, eight template types, finite conditions, pinned immutable release dependencies, atomic publication/rollback and scheduled release coordination |
| 8G commerce | Registry 2 with 19 real catalog/site bindings; native product selection/purchase/cart behavior, approved reviews, authoritative prices/stock, category grids/search/sorting/filtering |
| 8H operations | Durable signed publication-feed invalidation/checkpoints, bounded cleanup worker, CMS orphan sweep, deployment and rollback instructions, real PostgreSQL and production-artifact E2E verification |

Production video processing is deliberately **not enabled**: no reviewed decoder,
probe or resource-limited transcode infrastructure is available. Existing READY
persistent video references and validated provider embeds can render; the image
uploader has not been weakened to accept unverified video. Lab media is never
promoted to permanent URLs. S3 and deployed infrastructure remain external gates.

## Architecture and working workflows

`@commerce/visual-document` owns the neutral contracts. Registry 1 remains
compatible; registry 2 adds closed commerce/site bindings without editable prices,
inventory, credentials or executable expressions. The Admin-only Puck adapter
preserves UUIDs, nested slots, styles, SEO and persistent asset references.
`@commerce/visual-renderer` supplies shared presentation without the Puck editor or
Admin runtime. Header/body/footer rendering uses scoped presentation IDs without
rewriting stored UUIDs, preventing CSS/HTML identity collisions between documents.

Admin entry points:

- `/cms/visual/pages`: canonical page management and explicit creation.
- `/cms/visual/pages/<key>`: manual editing, media selection/upload, exact saved
  preview, revisions/restore and authorized publication controls.
- `/cms/visual/media`: production image upload/list/search/pagination/preview,
  alt editing and guarded deletion.
- `/cms/visual/site`: templates, Global Design drafts and pinned site releases.

ADMIN/SUPER_ADMIN can edit; SUPER_ADMIN alone changes publication. Guards remain
server-side and use authoritative sessions plus existing CSRF/origin protection.
The single-store model remains shared among authorized administrators; uploader
identity is attribution, not fabricated tenancy. Legacy documents are not
automatically converted, and old Homepage Builder behavior remains available.
Builder Lab routes, localStorage and temporary media remain isolated/development-only.

Page/template saves retain revision CAS and uncertain-write reconciliation.
Opt-in autosave and durable save-operation receipts are detailed in the completion
addendum below. Restore creates a new draft and
does not move publication/schedule pointers. Publication names an exact immutable
version. Site releases atomically pin design/template versions and update managed
publication pointers; generic independent publication is rejected. Scheduled
execution revalidates the pinned version, assets and the scheduler actor.

Public Storefront requests use only published PAGE/release projections. Native
route contexts, including real product/category identities, resolve header/body/
footer; cart/checkout/account/orders retain native chrome and transaction flows.
Missing assignments fall back to native layouts; valid empty documents stay empty.
Outages are not interpreted as missing content or replaced with demo data.

The live registry covers product title/image/price/compare-at/rating/description/
variants/stock/add-to-cart/related items, product/category grids, search/catalog
controls, and site logo/navigation/search/account/cart. Catalog visibility and
category ancestry are enforced. The API's variant-sale presentation now follows
the existing checkout sale window independently of a parent sale; compare-at
projects the actual field with the existing regular-price fallback. Order/payment
authority is unchanged. Real purchase widgets reuse native ProductPurchase/useCart.
Admin previews show read-only real public data, never promoted fixture commerce.

## Database and asset safety

Four additive migrations were authored and tested only on fresh disposable databases:

1. `apps/api/prisma/migrations/20261114160000_visual_site_release/migration.sql`
   adds the four builder document kinds and immutable `CmsVersionDependency` rows.
2. `apps/api/prisma/migrations/20261114180000_cms_operational_workers/migration.sql`
   adds `CmsConsumerCheckpoint` and `CmsMediaCleanupJob` with bounded counters.
3. `apps/api/prisma/migrations/20261115120000_cms_save_operations/migration.sql`
   adds immutable operation receipts and nullable media caption/original filename.
4. `apps/api/prisma/migrations/20261115130000_cms_preview_sessions/migration.sql`
   adds short-lived, session-bound exact-version preview grants.

Existing JSON/history/publication rows are not rewritten. No production migration
was run. All 26 repository migrations applied successfully to fresh PostgreSQL 17;
`prisma migrate status` reported up to date and `prisma validate` passed.

Asset save/publish/delete share sorted locks and row protection. Any retained
immutable version reference blocks physical deletion, including drafts/history
and schedules. Tombstone and cleanup job commit together; failed storage deletion
is retried. Metadata-commit compensation and grace-period orphan inspection cover
object-storage/SQL transaction boundaries without pretending they are one transaction.
Production image decoding/optimization and safe persistent URL policy are retained.
Document occurrence captions/alt overrides survive conversion. Library captions
and sanitized original filenames now persist independently; editing library
metadata does not rewrite immutable document overrides. Video processing remains
disabled until its decoding infrastructure is provisioned and verified.

Optional workers are disabled until explicitly configured. The cache worker reads
the durable feed in order, signs bounded events, and advances its checkpoint only
after successful invalidation. The Storefront endpoint validates HMAC/timestamps,
rate/size and replay bounds. CMS reads remain no-store. This does not purge an
unrelated CDN or refresh already-open tabs; catalog inventory is not a CMS cache.

## Bugs found through integration verification

- API production compilation omitted Prisma native engines. Nest asset copying
  now includes them; artifact checks hash source/output engines and import the client.
- Empty site-release projection became an empty HTTP body under Nest. The public
  endpoint now sends literal JSON `null`; a real HTTP regression protects it.
- A fixed editor error banner intercepted toolbar clicks. Its placement/hit-testing
  is corrected and the browser regression retains the actual save interaction.
- Independent template UUIDs could collide in composed CSS/HTML. Presentation
  scopes now separate regions without changing stored identity.
- Streamed `notFound()` and rewrite-status responses returned HTTP 200. An opt-in
  public preflight now returns the published not-found presentation as a direct
  404 response. Its internal origin is server-configured, not caller-controlled;
  it forwards no authentication. Presentation outages return controlled 503.
- Actual Product/Category identifiers are PostgreSQL TEXT. Publication binding SQL
  uses those existing columns correctly; the real database regression exercises it.
- Native cart/catalog helpers imported into the browser accessed private server
  environment configuration. They now use an explicitly inlined public API URL
  in the browser and retain private server configuration for SSR. A browser-mode
  regression and production-page error listeners protect that boundary.

## Prior complete integration verification

All heavy commands ran sequentially with bounded Node heaps and one build worker.

| Check | Actual result |
| --- | --- |
| Canonical contracts | 8 test groups passed |
| Lab/adapter/renderer Node regression | Passed, including 35 base widgets, theme/design/library/media and 19 live-binding adapter round trips |
| CMS unit run without database | 93 passed; 24 database tests explicitly skipped |
| Full API run without database URLs | 331 passed; 56 explicitly skipped |
| Real PostgreSQL CMS + catalog projection | 123 passed, no skips |
| Catalog PostgreSQL suite | 22 passed |
| New JSON-null real HTTP regression | Site integration suite rerun: 5 passed |
| Admin typecheck / API build-config typecheck / Storefront typecheck | Passed |
| Focused Admin/API/Storefront lint | Passed; broad CMS lint retains the existing unused `assert` warning in hero-slides.spec.ts |
| API production build and Prisma artifact check | Passed; API rebuilt again after JSON-null fix |
| Fresh Admin production webpack build | Passed compilation, TypeScript, static generation |
| Fresh Storefront production webpack build | Passed; rebuilt after the HTTP-status fix |
| Lab production isolation smoke | Passed against the fresh Admin artifact |
| Production editor browser | Passed: original 35 widgets, save/CAS/conflict/history/restore/UUID/responsive/auth isolation |
| Live commerce editor/native preview browser | Passed: all 19 bindings, actual edits/save/duplicate/history and 1280/768/390 iframe widths |
| Site Manager browser | Passed: template editing/native preview, design, release publication/schedule/cancel/live rollback, role separation and no Lab storage |
| Production image Media Manager browser | Passed |
| Lab Library/Media browser | Passed separately, including real image/MP4 decoding and existing assertions |
| Full combined Lab browser final retry | Passed, exit 0; base editor, all expanded widgets, Theme Builder, Design System and Library/Media |
| Real production-artifact E2E | Passed with real persisted Admin sessions, API, PostgreSQL, Admin and Storefront; native Add to Cart stores the authoritative product/price/quantity |

The real E2E also verifies draft non-disclosure, stale 409, guest/staff denial,
ADMIN publish denial, HTTP 413, manual browser editing/save/publish, public real
catalog, atomic header/footer/design composition, distinct render identities,
responsive widths, native cart chrome, authenticated preview, restore without
publication changes, exact live rollback, API 410 and actual Storefront HTTP 404.
Its external browser requests are blocked. It creates only disposable test data,
requires an empty isolated database and free fixed ports, and owns its server
processes/media path. It never submits an order/payment or contacts a gateway.

The final E2E was rerun after the public/client API configuration fix and includes
public Storefront and authenticated-preview `pageerror` listeners. It passed with
zero browser JavaScript errors and asserted both the visible not-found body and
HTTP 404. Storefront CMS regressions/typecheck and the fresh production build
passed after that fix. Final changed configuration/proxy/test lint also passed.
The task's disposable container was removed and Docker restored to its original
stopped state. No user applications or Windows memory/pagefile settings changed.

The first combined Lab browser run passed base editing, all 25 expanded
widget lifecycles, Theme Builder and Design System, then its process exited
4294967295 before the final Library/Media portion completed. That combined run is
not a pass. Library/Media passed separately without removing any assertion. The
final complete combined rerun passed with a bounded 192 MB runner and 768 MB Next
worker, after the disposable database was removed and Docker returned to its
original stopped state. No assertion was removed or suppressed.

Final API build-config typecheck, focused changed API/script lint and engine
artifact check passed again. Full Storefront lint was actually rerun: **7 errors
and 18 warnings**, matching the recorded baseline. New Storefront integration
files passed focused lint. Targeted tracked-file whitespace checking passed;
Git emitted only line-ending conversion notices. The unrelated seed file was
not changed to hide its earlier whitespace issue.

Historical unrelated failures remain visible: API full typecheck TS6059 from the
hero spec importing Storefront sources outside rootDir; Storefront hero contract
and product-gallery browser issues; earlier lint baselines. A separate real
Orders run had 37 passes/one failure: its duplicate-payment message assertion
expects `duplicate`, while existing authority rejects the already processed claim
earlier with a pending/amount message. Neither that Order source nor assertion
was changed. Do not infer full commerce/payment deployment readiness from CMS tests.

## Deployment requirements and remaining boundaries

Follow [deployment and rollback requirements](builder-step8-deployment.md).
Review/apply additive migrations in the deployment process; regenerate Prisma;
build with the real public API origin; configure HTTPS/CORS/session/preview topology,
durable local storage or S3, trusted internal Storefront origin and optional worker
secrets/monitoring. Retain last-good page/settings/release versions and dual readers.

Production video decoder/probe/transcode infrastructure, actual S3 credentials and
storage verification, deployed proxy/CDN behavior, backup/restore and rollback
drills, production monitoring and payment gateways are unverified external gates.
No production release was performed and no production-readiness claim is made.
Live-linked reusable sections, multi-store tenancy and Lab import automation
are not enabled. `BUILDER_LIBRARY` remains fail-closed;
existing local Lab template libraries were not connected to production.

Exact source paths are recorded in [the file inventory](builder-step8-files.md).
Ignored `.next-step8` scripts/logs are local verification artifacts, not runtime
configuration or production persistence. Reproduce real E2E only with a fresh
`commerce_cms_validation_e2e*` database on localhost and the three built artifacts:

```powershell
corepack pnpm --filter api test:artifact
# Set CMS_E2E_DATABASE_URL explicitly to that disposable database first.
corepack pnpm --filter api test:visual-cms:e2e
```

## Completion addendum — 2026-11-15

The previous manual-only save boundary is superseded by the explicit request to
finish the remaining implementation, including autosave. Existing Steps 2A–8C.2,
legacy documents, commerce authority and development-only Lab protections remain.

### Newly finished requirements

- **Durable retry-safe saves:** immutable operation receipts commit in the same
  serializable document-lock/CAS transaction as the version, references and audit.
  Retrying the same UUID/body/actor returns its original acknowledgement; changing
  the actor, body, reason or expected revision returns conflict. Concurrent retries
  cannot create duplicate versions. A concurrent transaction may receive 409 and
  must explicitly retry/reconcile; there is no silent revision rebase.
- **Page and template autosave:** opt-in two-second debounce, one in-flight save,
  unchanged-content suppression, server-side 1.5-second write spacing, offline
  pause, dirty-snapshot acknowledgements and explicit same-operation retry after
  uncertain writes. Invalid edits remain editable; conflicts/permission failures
  block writes. History and preview/publication dialogs pause autosave. Preview and
  publication first flush dirty content and refuse to proceed if newer edits remain.
  Creating a new page still requires an explicit first manual save, then reload to
  obtain server capabilities. Global Design/release managers retain manual saves.
- **Durable preview sessions:** exact PAGE/template version, published design,
  optional product context, actor and actual Admin session are pinned for at most
  five minutes. Only token hashes persist. Creation has a per-actor rate limit;
  bounded expired-grant cleanup preserves the rate window. Expiry, another session,
  role revocation or a wrong token fails closed. The same-origin Admin exchange
  uses bounded streaming input, CSRF/origin checks and a scoped HttpOnly secure
  cookie. Browser JSON/URLs never receive the raw token. Both proxy and native
  preview recheck grants; public Storefront rendering cannot consume them.
- **Persistent media metadata:** captions and sanitized original filenames use
  nullable additive columns. The production Media Manager edits bounded captions
  and alt text. Existing occurrence-specific document metadata stays independent.
  Existing image decoding/WebP optimization, retained references and cleanup remain.

### Final verification of this addendum

All commands ran sequentially with bounded heaps. Tests used disposable loopback
PostgreSQL 17 databases; no deployed database or production content was touched.

| Check | Actual result |
| --- | --- |
| Contract tests | 8 groups passed |
| Existing Lab/adapter/renderer Node regression | Passed |
| Production editor Node regression, including lost-ack retry/in-flight edits | Passed |
| Full API suite without database URLs | 331 passed, 59 explicitly skipped |
| Complete real PostgreSQL CMS suite | 120 passed, no skips |
| Migration deployment/schema validation | All 26 migrations applied to fresh databases; validate/status passed |
| API production build/build-config typecheck/artifact engine check | Passed |
| Standalone Admin and Storefront typechecks | Passed |
| Full API typecheck diagnostic | Only the existing five cross-root TS6059 diagnostics from the hero spec/Storefront imports |
| Fresh Admin and Storefront production webpack builds | Passed compilation, TypeScript and static generation |
| Focused changed Admin/API code and test lint | Passed, no new warnings |
| Lab production-isolation smoke against final Admin artifact | Passed |
| Production-artifact browser E2E | Passed with real API, database and persisted sessions |

The final E2E preserves the previous manual editing/publication, catalog/cart,
CAS/RBAC/413, release composition, responsive, restore, rollback and actual HTTP
404 assertions. It adds real decoded image upload/caption persistence, forbidden
preview origins/missing CSRF header, hashed-grant exchange/expiry, actual debounced
autosave, offline/reconnect and save-before-preview. No browser JavaScript error
was recorded. Uploaded images and all server processes belonged to the disposable
test fixture; no order/payment was submitted or gateway contacted.
The owned disposable database container was removed and Docker Desktop restored
to its original stopped state. No user application or memory/pagefile setting was
changed. A 512 MB full-API diagnostic attempt exhausted its heap; the sequential
896 MB rerun completed and reported only the known TS6059 baseline above.

An initial new E2E found that Next's internal localhost URL differed from the
browser's public loopback origin. The exchange now checks configured public Admin
origins (or actual request Host), retains CSRF/cross-site rejection, and forwards
the validated public origin to the API. A new database metadata fixture initially
omitted required uploader attribution; the fixture was corrected. No assertion,
authorization check or validation was removed. The final unchanged-source E2E
passed after rebuilding the affected artifact.

Earlier full Lab browser results above remain historical; that expensive combined
suite was not unnecessarily repeated for this production-only follow-up. The
existing Lab Node suite and fresh-build production gates were rechecked. Source
paths for this follow-up are appended to the linked inventory.

### Remaining external gates and deliberate boundaries

The implementation is reviewable, not a production deployment. Production video
uploads remain blocked: no reviewed decoder/probe/transcode executable or isolated
worker infrastructure is provisioned. No unverified video acceptance was added.
S3 credentials/delivery, deployed HTTPS/session/reverse-proxy/CDN behavior, backup
restore/rollback drills, monitoring and payment gateways still require operator
verification. Apply the four additive migrations through deployment review and
enable coherent feature flags; test artifacts use loopback origins and must be
rebuilt for real public HTTPS origins. No production migration/publication occurred.

Live-linked sections, multi-store tenancy and automatic Lab imports are separate
design work, not hidden implementations. Production reusable-library documents
remain fail-closed; local Lab libraries are never promoted automatically. These
boundaries and the video/deployment blockers prevent an unqualified claim that
every infrastructure-dependent production requirement is complete.
