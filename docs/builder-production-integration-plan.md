# Step 8A — Production CMS integration architecture and migration plan

Status: audit and proposal only. No application code, dependencies, production
documents, database schema or publication state were changed for this report.
All proposed files, endpoints, models and workflows below require a later
implementation phase. Source inspection does not verify the deployed database,
applied migrations, infrastructure configuration or actual production content.

## A. Verified existing architecture

### Content storage and lifecycle

The source of truth is PostgreSQL through Prisma. Exact model definitions are in
`apps/api/prisma/schema.prisma`:

| Existing model | Verified responsibility |
| --- | --- |
| `CmsDocument` | Unique `(kind,key)`; state, optimistic `revision`, current publication pointer, schedule pointer/time/actor |
| `CmsVersion` | JSON content, canonical SHA-256 hash, monotonically allocated per-document version, author/time |
| `CmsAuditEvent` | Actor/action/version/metadata history |
| `CmsPublicationEvent` | Durable sequence-based publication change feed, unique document/revision |
| `CmsMediaAsset` | Storage key, MIME, byte size, dimensions, alt text, public URLs, uploader, soft deletion |
| `CmsAssetReference` | Many-to-many asset references for individual immutable versions |

Kinds currently are `PAGE`, `THEME`, `SITE_SETTINGS`, `NAVIGATION`. There is no
production template, release, reusable-library or global-design kind. There is
no mutable draft row or draft pointer: `CmsService.inspect()` returns the latest
version, independently of the current published version. Draft saving after
publication leaves that publication live; state alone does not identify whether
there are unpublished edits.

`apps/api/src/cms/cms.service.ts` verifies:

- `draft()`: strict validation, serializable transaction, document advisory lock,
  `expectedRevision` check, new version, asset references, revision increment and
  `DRAFT_SAVED` audit event. Every successful save creates an immutable version.
- `publish()`: selects an explicit version or latest, revalidates content/media,
  atomically updates the publication pointer/state, clears schedule and records
  audit/publication events. The operation is atomic for one document, not a
  multi-document website release.
- `schedule()` pins a version, not whichever draft exists when the timer fires.
  Scheduling is limited to the next 366 days. `publishDue()` locks/rechecks the
  schedule, content/media and scheduler actor's active SUPER_ADMIN permission.
- `withdraw()` clears publication/schedule, increments revision and retains
  history; archive changes state to ARCHIVED. `publish()` can republish a retained
  version. The rollback controller calls `publish(...,'ROLLED_BACK')` and changes
  live content immediately.
- `event()` serializes publication feed sequence allocation through a global
  advisory lock. `changes()` provides an ordered cursor feed; it is not itself a
  cache invalidation worker.

`apps/api/prisma/migrations/20261018120000_cms_publishing_guards/migration.sql`
declares composite foreign keys preventing cross-document publication/schedule
pointers, state/revision checks and immutable UPDATE/DELETE triggers on versions,
audit events and publication events. These are verified migration definitions;
their presence in the deployed database still needs a read-only preflight.

`apps/api/src/cms/cms-scheduler.service.ts` (`CmsScheduler`) runs once per minute
unless `CMS_SCHEDULER_ENABLED=false`, avoids overlap in its own process and logs
failures. Multiple API instances rely on transaction locks/rechecks, not a
distributed timer leader. `cms:publish-due` also exists in API package scripts.
Failed due items remain retryable; production needs alerting/backoff for repeated
validation failures.

### APIs, Admin and permissions

`apps/api/src/cms/cms.controller.ts` exposes:

| API, relative to `/api/v1` | Current authorization/behavior |
| --- | --- |
| `GET /admin/cms`, schema, media, inspect, versions, events, version detail | Authenticated Admin session; no explicit role restriction on these reads |
| `PATCH /admin/cms/:kind/:key/draft` | ADMIN or SUPER_ADMIN |
| Publish, rollback, schedule, cancel-schedule, unpublish, archive | SUPER_ADMIN |
| `GET /admin/cms/changes` | SUPER_ADMIN |
| `GET /storefront/cms/pages`, `/:kind/:key` | Public; published projection only, no-store; document response supports ETag/304 |

`CmsService.published()` does not return internal drafts, audit actors or schedule
metadata. `publicPages()` lists published PAGE keys and excludes SEO noIndex
content; it is used as a public-page listing, not template discovery.

`apps/api/src/auth/auth.module.ts` installs `AdminGuard` globally. The guard in
`auth.guard.ts` checks the authoritative session and role metadata, with custom
CSRF header and origin/cross-site checks on writes. `AuthService.session()` in
`auth.service.ts` rejects expired/revoked sessions and inactive users.
`auth.controller.ts` scopes the HttpOnly, SameSite=Lax session cookie to
`/api/v1`, with Secure in production. Do not assume a Storefront page route can
read this cookie or that separate Admin/Storefront hostnames share it.

`apps/admin/src/components/cms/cms-workspace.tsx` (`CmsWorkspace`) uses revision
CAS for manual saves/publication. `restore()` loads historical content into the
editor and marks it dirty; a subsequent Save creates the restored draft. It is
not a durable restore endpoint. Preview is illustrative Admin rendering, not a
production Storefront draft session. There is no debounced autosave in this
workspace. Preserve `visual-homepage-builder.tsx` and `/cms/pages` during rollout.

### Storefront and rendering

- `apps/storefront/src/lib/cms.ts`: `published()` uses no-store fetch, an 8-second
  timeout and React request memoization. Only 404 becomes missing content;
  HTTP/network/timeout/invalid responses raise `CmsUnavailableError`.
  `getCmsConfig()` loads published settings/theme/navigation with fallback tokens.
  `getHomePage()` selects the published settings' homepage key.
- `apps/storefront/src/app/page.tsx` (`Home`): a published empty page stays empty;
  missing CMS homepage gets the existing default homepage. `?count=` only affects
  the missing-page fallback. Do not reintroduce a CMS bypass.
- `apps/storefront/src/app/[key]/page.tsx` (`Content`) renders published custom
  PAGE content and calls notFound for missing content. Static routes take
  precedence; CMS keys cannot currently express arbitrary nested URL paths.
- `apps/storefront/src/components/cms-sections.tsx` (`CmsSections`, `Block`)
  implements the legacy flat block renderer, including recentlyViewed and
  customerReviews. The API allowlist is `BLOCK_SCHEMAS` in
  `apps/api/src/cms/cms-schema.ts`; `PAGE_SCHEMA` supports at most 100 sections.
- Product, shop, category, search and 404 layouts are route/component code, not
  production Theme Builder documents: `app/product/[slug]/page.tsx`,
  `app/shop/page.tsx`, `app/category/[slug]/page.tsx`, `app/search/page.tsx`,
  `app/not-found.tsx`. Header/Footer are `components/store-shell.tsx`, composed
  by `StoreFrame` in `app/layout.tsx`. Cart/checkout remain dedicated routes.
- `StoreFrame` applies existing theme CSS variables and displays a deliberate
  temporary-unavailable view when config retrieval fails. It must not silently
  replace a migrated website with unrelated demo content during outages.

There is no CMS publication-feed consumer or Storefront revalidation handler in
the inspected application source. CMS reads are no-store; React `cache()` is not
a durable cross-request publication cache. Catalog category responses separately
declare HTTP caching in `StorefrontController.categories()`.

### Verified gaps affecting production readiness

| Gap | Exact source/evidence | Consequence |
| --- | --- | --- |
| Current validator rejects nested builder envelopes | `cms-validation.ts: validateCmsContent`; `cms-schema.ts: PAGE_SCHEMA` requires title/sections, 100 KB UTF-8 limit | Lab JSON cannot be saved directly |
| Lab contract is Puck-shaped and size is character-based | `apps/admin/src/components/builder-lab/document.ts: validateDocument/serializeDocument` | Requires an explicit adapter and UTF-8 byte validation |
| No tenant boundaries in CMS/catalog models | `schema.prisma`: CmsDocument/CmsMediaAsset/Product/Category/AdminUser | Uploader ID is audit attribution, not tenancy; payment gateway storeId is unrelated |
| Some authenticated CMS reads admit STAFF/MANAGER | `CmsAdminController` read methods lack roles metadata; `AdminGuard` | New builder draft/preview endpoints need explicit permissions |
| Media validation is global, not uploader-scoped | `CmsService.assets()` checks available IDs/URLs only | Define shared-store ownership before future multi-store support |
| Media delete only guards currently published direct versions | `cms-media.controller.ts: remove()` | Draft/scheduled/historical media can be removed; old revisions may become unrestorable; check/delete also needs concurrency protection |
| No production caption/file-name/video processing contract | `CmsMediaAsset`; `MediaStorage.put()` and `prepareImage()` | Extend production media deliberately, not with Lab URLs |
| Existing orphan cleanup omits CMS | `apps/api/scripts/cleanup-media.ts`, loop over products/categories | CMS/video cleanup and retries need explicit implementation |
| Actual compare-at field is not projected | `catalog/storefront.controller.ts: select`; `storefront/lib/storefront.ts: product()` derives compare-at from regular-versus-effective price | Do not present Product.compareAtPrice as already supported |
| Variant sale presentation and checkout can differ | `StorefrontController.present()` gates variant sale on product-level onSale; `OrdersService.create()` evaluates chosen variant price/sale against product sale dates | Resolve parity through a separately reviewed commerce fix before enabling dynamic purchase widgets; JSON must not compensate |

## B. Proposed production document contract

Recommendation: reuse `CmsVersion.content`, but make the canonical contract
independent of Puck. Keep legacy PAGE JSON unchanged. Introduce a discriminated
visual PAGE alternative; absence of `format` means legacy, not malformed visual.
Example shape, illustrative rather than an implemented validator:

```json
{
  "format": "ds-mart-page",
  "schemaVersion": 2,
  "registryVersion": 1,
  "title": "About DS Mart",
  "seo": { "title": "About DS Mart", "noIndex": false },
  "design": { "source": "site" },
  "tree": [
    {
      "id": "69c7efc5-0898-4545-8546-63951233d183",
      "type": "layout.section",
      "props": {},
      "styles": { "source": "global", "spacing": "section" },
      "slots": {
        "content": [
          {
            "id": "486453da-1a17-4b46-81fe-1a08273787a5",
            "type": "text.heading",
            "props": { "text": "Thoughtfully selected essentials", "level": "h1" },
            "styles": { "source": "global", "typography": "h1" },
            "slots": {}
          }
        ]
      }
    }
  ]
}
```

Version 2 identifies this PAGE contract; registryVersion identifies component
semantics/defaults. Global designs, templates and reusable sections have their
own discriminated envelopes, all sharing the same node and safe-style models.
Keep SEO at the top level so page listings/metadata retain their existing shape.
Revision, author, publication state and route identity belong to server records,
not editor-controlled JSON.

Proposed initial limits: 200 nodes, depth 12 with root nodes at depth 0, 200,000
UTF-8 bytes for a complete visual document, 20 records per collection/400 total,
5,000 characters per text property, and bounded per-widget query/pagination
limits. Legacy content keeps its current 100 KB/100-section contract. Treat
transport limits, serialization size and recursion limits independently. Lab's
200,000-character maximum is not equivalent for Bengali/other multibyte text.

New nodes use UUIDs, unique across the document and stable across saves/restores.
A documented legacy-ID allowance can preserve imported safe IDs rather than
rewriting them silently. Duplicate/insert regenerates every descendant ID;
composition uses document/version/node identity for React keys without mutating
stored IDs. Reject duplicate/reserved IDs, unknown types/properties/slots,
incompatible nesting, invalid enums, non-finite numbers, unsafe URLs and arbitrary
HTML/JS/CSS. A registry explicitly declares allowed children and properties.

Media props reference persistent `assetId` values with occurrence-specific
alt/caption overrides. Provider embeds use validated provider/video identifiers
and fixed iframe origins. Do not persist arbitrary iframe HTML or temporary
URLs. Rich text remains a safe structured grammar/AST; authoritative product
description rendering reuses the existing sanitizer package.

Create a framework-neutral `packages/visual-document/` contract package and a
shared `packages/visual-renderer/` presentation package. Contracts must not import
React, Puck or Admin/server internals. Runtime validation runs at draft save,
preview, publish, scheduling and import; public rendering checks the supported
envelope/registry and fails safely on incompatible data. Do not derive permanent
validation from mutable Puck field definitions.

An Admin-only `puck-adapter.ts` converts canonical nodes/slots/styles to Puck
`Data` and back through an explicit mapping. Puck root/zones/history/metadata and
editor-only UI state never enter the permanent contract. Reject unsupported
adapter mappings instead of dropping nodes. Preserve local/global/inherited style
semantics and versioned defaults. Test both directions including nested slots.
The public renderer consumes canonical nodes directly, without the Puck editor.

## C. API changes required — recommendations

Preserve all legacy routes/DTO behavior. Add an explicitly authorized visual
surface, rather than routing normal saves through Lab endpoints:

| Proposed API | Contract |
| --- | --- |
| `GET /admin/cms/visual/pages/:key` | Latest canonical draft, publication summary, revision and renderer capability |
| `PUT /admin/cms/visual/pages/:key/draft` | Canonical content, expectedRevision, operationId, save reason |
| `POST .../restore` | Source version + expectedRevision; creates a new immutable draft, never republishes implicitly |
| `POST .../preview-sessions` | Saved version/revision plus preview context; returns short-lived authenticated preview access |
| Existing page publish/schedule/withdraw APIs | Reuse lifecycle engine after format-aware validation; explicit version and revision for new UI |
| `/admin/cms/visual/templates`, designs, library | Typed document management using the same revision/version machinery |
| `POST /admin/cms/visual/releases/:key/publish` | Release revision, pinned dependency versions and expected dependency revisions |
| `GET /storefront/cms/render-context` | Normalized bounded route context; published page/template/design composition only |
| `PATCH /admin/cms/media/:id` and video upload/status | Persistent metadata and processing lifecycle, existing authority rules tightened explicitly |

All paths above are proposals. Do not expose a public generic version reader or
client-supplied arbitrary path/SQL resolver. Preserve current public legacy APIs;
visual readers must be deployed before publishing visual content because the
current `getCmsPage()` response check requires `sections`.

Add server-side writer-format protection: legacy draft requests must not replace
a visual latest draft/publication accidentally, even with a fresh revision. New
endpoints identify the expected content format; legacy endpoints default to the
legacy format. Cross-format conversion is a separate explicit operation. The old
Admin workspace should display an editor badge/link instead of interpreting an
unrecognized document. Validate reserved route keys and do not shadow cart,
checkout, account, orders, API or other static routes.

## D. Smallest safe database migration proposal

**Initial visual custom-page pilot: no new content table or JSON column is
required.** PAGE versions already store JSON, multiple keys, history and
publication. Extend application validation/reader support first. Do not mutate
existing immutable version rows or hashes during conversion.

For subsequent production Theme Builder capabilities, add typed enum values
`BUILDER_TEMPLATE`, `DESIGN_SYSTEM`, `BUILDER_LIBRARY`, `SITE_RELEASE` to
`CmsDocumentKind`. Reuse CmsDocument/CmsVersion for their lifecycle. Do not reuse
THEME/default or hide templates inside PAGE records, which would pollute public
page listings. Keep existing THEME settings and SITE_SETTINGS documents intact.

Recommended small relational additions when releases are implemented:

- `CmsVersionDependency(ownerVersionId,targetVersionId,relation)` with composite
  primary key, target index and restrictive FKs. This records pinned release
  dependencies and supports safe retention/impact analysis. Cycles and ownership
  are rejected in application validation; database FKs alone cannot enforce them.
- `CmsSaveOperation(documentId,operationId,resultVersionId)` unique on document/
  operationId, with recorded actor/request hash or equivalent verification. This
  makes save retries idempotent and avoids duplicate autosave versions on timeout.
- `CmsConsumerCheckpoint(consumer,sequence)` for an eventual publication-feed
  worker. This is not needed for the initial no-store rollout.
- Optional save-reason/source-version metadata can use `CmsAuditEvent.metadata`
  first; a new CmsVersion column is not necessary just to distinguish manual
  saves, autosaves, restores and imports.

Media extensions, deployed only with persistent media work: nullable caption,
originalFilename and durationMs; a processing state defaulting existing assets
to READY. Derive image/video kind from validated MIME instead of duplicating it.
Add content hash only if implementing verified deduplication/idempotent import.
Add a persistent media-job/cleanup ledger if asynchronous video processing is
enabled. Validate existing rows before constraints; never rewrite storage keys
or regenerate existing URLs during the additive migration.

No tenant migration is proposed for a single-store deployment. True multi-store
support requires a separate commerce-wide ownership design, not merely adding a
tenantId to CMS JSON. An actual deployed-schema/data audit, backup/restore drill,
index/lock assessment and explicit migration approval are prerequisites.
Deploy compatible generated Prisma clients/API readers before creating records
with new enum kinds. Keep new builder kinds out of the legacy unfiltered Admin
listing unless the caller explicitly requests the new capability. Enum additions
are retained during rollback; an old binary must not be exposed to unsupported
content just because the database migration itself was additive.

## E. Product widget integration design

Verified authority: `Product`, `ProductVariant`, `ProductImage`, `Category`,
`Inventory`, `ProductReview` in `apps/api/prisma/schema.prisma`.
`apps/api/src/catalog/storefront.controller.ts` (`StorefrontController.products`,
`product`, `present`) enforces active/visible/non-deleted products and visible
category ancestry. It calculates effective sale pricing and available stock
from quantity minus reserved, including active variants. Do not use legacy
`Product.stock` as a builder stock source. `StorefrontQueryDto` bounds source and
selected-ID query formats. Trending/recommended currently map to featured
filtering; do not claim a recommendation engine exists.

`apps/storefront/src/lib/storefront.ts` (`product`, `getProduct`, `getProductPage`,
`getCategory`, `getCategories`) is the current public-data adapter.
Its `product()` currently accepts BDT only; a design token or widget currency
selector must not imply multi-currency commerce support.
`components/product-overview.tsx` and `product-purchase.tsx` coordinate variant
selection and purchase UI; `lib/cart.ts: useCart()` owns the existing cart flow.
`apps/api/src/orders/orders.service.ts: OrdersService.create()` rechecks catalog
prices, sale windows, inventory/reservations and selected variants transactionally;
client prices are not trusted. Preserve that authority and checkout/payment/order
services without builder-specific pricing or stock writes.

| Dynamic widget | Proposed binding and reuse |
| --- | --- |
| Title | Current route product.name, or an explicitly selected visible product ID |
| Image/gallery | ProductImage ordering/variant association and alt text; share variant context with purchase UI |
| Price | Existing effective/variant price DTO; decimal-safe backend authority, normal storefront currency formatting |
| Compare-at price | Add a separately reviewed public projection for Product.compareAtPrice; preserve documented sale regular-price fallback and existing checkout semantics |
| Rating | `ReviewsService.getProductReviewsSummary()` in `apps/api/src/reviews/reviews.service.ts`, approved reviews only |
| Description | Authoritative product description through `packages/product-content/index.js` sanitizer; no editable duplicate description in dynamic-widget JSON |
| Variant selector | Shared product selection provider wrapping existing ProductOverview/ProductPurchase behavior; JSON only controls presentation |
| Stock | DTO availableStock/trackInventory semantics, including inactive/missing variants and current inventory rules |
| Add to Cart | Existing useCart/ProductPurchase callbacks, variant ID/quantity validation, tracking and user feedback; never a new checkout API |
| Related products | Existing category-scoped query/exclusion pattern in product route `Related`; bounded results |
| Product grid | Validated source/categoryId/productIds, bounded query/page size; existing product-card presentation and links |
| Category grid | Existing public categories with visibility/ancestor rules, images/counts as supported |
| Search/sort/filter | Existing public query DTO and `getProductPage`; normalized search parameters, allowlisted sorting, bounds and stable pagination |

JSON may contain references, query configuration and presentation choices. It
must never contain authoritative editable prices, stock counts, credentials,
discount formulas or arbitrary property-path expressions. A closed binding union
such as currentProduct/selectedProduct/productQuery replaces string evaluation.
Batch identical queries per request; avoid a query per card/leaf widget.

Do not promote Lab fixture placeholders by renaming their labels. Replace them
through an explicit mapping with real data adapters, context requirements and
safe missing-data states. Static Pricing Card/testimonial sample copy is not
authoritative product price/review data. Preview can show labeled fixtures before
binding, but publishing a dynamic widget with an unresolved required binding must
fail. Resolve the verified pricing/compare-at gaps above before purchase-template
rollout through their own reviewed changes and regression tests.

## F. Theme assignment and atomic composition

Propose versioned BUILDER_TEMPLATE documents for header, footer, product, shop,
category, search, notFound and customPage. Use stable database product/category
IDs for specific conditions, not Lab fixture IDs or mutable slugs. Conditions are
a finite typed union: global, route type, selected product/category, exact custom
page key, with explicit bounded exclusions. No executable predicates or regex UI.

Priority: exact resource/page 300, route type 200, entire site 100. Restrict which
conditions apply to each template type. Reject equal-priority overlaps under a
shared release lock; deterministic ID sorting must not silently resolve an
ambiguous assignment. Missing/deleted/hidden resources are ineligible. Header,
body and footer resolve independently from one normalized request context.

SITE_RELEASE is an immutable manifest containing assignment rules, exact template
version IDs and the site design version ID. Page bodies can remain independently
published PAGE documents. A request resolves the release and its dependencies in
one consistent snapshot and passes a single context to header/body/footer.
`design.source=site` resolves through that published manifest, so a global-design
release updates bound components without resaving every page. Local overrides
remain local. Reusable sections initially insert snapshots with fresh IDs;
live-linked sections require separate dependency/version semantics later.

Release publication must atomically validate/CAS and update the manifest and
managed dependency publication pointers, with sorted document lock ordering.
Direct independent publication of release-managed template/design documents must
be rejected or go through the same release operation. Otherwise pinned versions
can disagree with current publication pointers. A referenced template/design
cannot be unpublished alone: return 409 with dependency information, or perform
an explicit atomic release that removes/replaces its assignments and withdraws it.
Rollback publishes a new release from retained snapshots and coherently restores
managed pointers; it never edits an old immutable release/version.
Enforce this in the service layer used by every controller, including legacy
publish/rollback/unpublish routes. Extend `CmsService.publishDue()` to dispatch
SITE_RELEASE schedules through the same atomic coordinator; changing only the
scheduler timer wrapper would leave scheduled publication inconsistent.

Only active-release-authorized, published dependencies may render. A historical
version ID supplied in a public request never grants access to draft content.

Fallback policy is explicit and route-specific:

- No assignment: existing native Header/Footer/PDP/archive/search/404 layout.
- Valid empty template/page: render intentionally empty content; do not substitute
  unrelated demo content. Mark disabled assignments explicitly when withdrawal
  should remove a region.
- Missing product/category: preserve real notFound/redirect behavior. A template
  cannot make an invisible catalog item public.
- CMS/network/validation outage: controlled unavailable response, or a separately
  approved last-known-published snapshot. Never fetch latest drafts as fallback.
- Keep commerce/cart/checkout/account/order routes outside body-template override
  initially. Their native transaction flows remain unchanged.

Header/footer integration needs request-context composition above the page body;
root layout must not infer conditions from an untrusted arbitrary pathname
header. Plan a route composition boundary/route group providing normalized
context, keeping cart providers, metadata, tracking, contact widget and existing
StoreFrame services. Verify actual 404 status: streamed notFound boundaries can
return 200, as already observed in the Lab. A custom 404 design must preserve
HTTP/robots semantics, not merely display a 404 heading.

## G. Persistent media and migration

Reuse `apps/api/src/media/media-storage.service.ts` (`MediaStorage`,
`LocalMediaStorage`, `prepareImage`), `s3-media-storage.service.ts`
(`S3MediaStorage`) and `cms-media.controller.ts`. Current production uploads
accept images up to 5 MB, validate signatures/dimensions, strip metadata and
produce 2000px WebP plus 320px thumbnail. Local delivery is configured by
`apps/api/src/main.ts` under `/uploads` with nosniff/CSP; S3 uses configured public
URLs and immutable cache headers. Existing media URLs are public assets even
when a referencing CMS document is a draft; current infrastructure does not
provide confidential draft-media access.

Extend the storage abstraction for validated video objects and poster variants
without weakening image preparation or writing arbitrary extensions. Production
video requires bounded server-side probing/decoding, explicit supported codecs,
duration/dimension/size limits and a processing/ready state. Lab MP4 structural
validation is insufficient as a production decoding/transcoding guarantee. Use
isolated resource-limited workers with no arbitrary outbound fetching; select
and approve the actual probe/transcode tool before enabling video uploads.
Initially keep upload formats no broader than verified H.264/AAC MP4.

Quarantine video outside the publicly served local mediaRoot, or under private
S3 staging keys. Only READY assets receive final public URLs; drafts cannot
reference failed/processing assets for publication. Validate MIME compatibility
per widget/slot, including image posters and video sources. Preserve filenames
as sanitized metadata, never filesystem paths. Metadata edits preserve each
document occurrence's explicit alt/caption overrides.

Object storage and PostgreSQL cannot share a transaction. Use staged objects,
idempotent metadata commit, compensating deletion, a durable cleanup/job ledger
and a grace-period orphan sweep scoped to generated CMS keys. Retry failed
cleanup instead of swallowing it. Reuse existing image compensation while adding
fault-injection coverage. Protect active publications, release dependencies,
schedules and retained rollback revisions from physical deletion. Coordinate
reference validation/publication/deletion with common asset locks so deletion
cannot race publication. Define retention explicitly; existing immutable
asset-reference rows cannot simply be deleted by a new prune endpoint.
The safe initial policy is to block physical deletion for any retained
`CmsAssetReference`, not just the currently live version. Introduce narrower
retention rules only after archival and rollback guarantees are defined.

Migration is a future, explicit operator action, never a production connection
to the Lab process store:

1. Export a validated Lab document and identify every process-memory, root sample,
   external and provider-media reference. Expired Lab files are unrecoverable
   from their URL; require the original file/re-upload.
2. Operator supplies files to the authenticated production upload workflow after
   approval. Revalidate/re-encode; preserve supplied alt/caption sidecar metadata.
   Do not let a production server fetch arbitrary Lab/external URLs (SSRF risk).
3. Build an explicit import map from old references to READY production asset IDs.
   Rewrite a new draft through the canonical adapter and validate the full tree.
4. Block publishing while any `builder-lab` path, temporary object ID, unknown
   sample URL or unresolved required asset remains. Store the import mapping/
   source checksum in audit metadata; retries must not duplicate documents.
5. Preview and publish only through normal production permissions. Do not delete
   source files or original published CMS versions as part of import.

## H. Save, publication and revision workflow

Manual Save and autosave share the same strict draft service, revision CAS and
idempotency rules. Suggested autosave debounce: 1.5–2 seconds after a valid edit,
with a single in-flight save per document and a queued latest state. Skip
unchanged canonical hashes. Distinguish local edits, saving, saved, offline/error
and conflict; never mark a later edit saved merely because an earlier response
arrived. Flush pending state before Preview/Publish; publishing names the exact
saved version and expected document revision.

Every committed autosave initially creates a snapshot using existing immutable
versions. Bound frequency, rate-limit writes and paginate revision UI. Do not
overwrite/coalesce committed CmsVersion rows to reduce history size; retention
requires a separate reviewed policy because immutable triggers currently prevent
deletion. Save reason and restore source go in audit metadata.

On 409, stop autosave, retain local edits and offer reload/compare/explicitly
rebase. Do not fetch a new revision and silently retry an overwrite. On timeout,
retry the same operationId or query its result before creating another snapshot.
Server requests with a reused operationId and different actor/body hash fail.

Restore creates a new draft from the selected retained version, revalidating
current schema, media and component support. It does not change the publication
pointer. Direct live rollback remains an explicit SUPER_ADMIN action. Unpublish
and archive remain distinct; both increment revisions and invalidate published
resolution. Schedules pin exact versions, including release dependencies where
applicable, and revalidate authority at execution. A template's media must not
disappear between scheduling and execution.

## I. Security, scope and authenticated preview

Maintain existing role separation: ADMIN/SUPER_ADMIN can edit; SUPER_ADMIN alone
publishes, schedules, rolls back or withdraws. Explicitly require these roles on
new builder reads, exports, previews and media mutations; client UI guards are
not authorization. Keep legacy read behavior unchanged unless a separately
reviewed permission tightening is approved.

This repository is a single-store schema. Treat resources as shared by authorized
store administrators, with uploadedBy/createdBy retained as audit attribution.
Derive a trusted deployment/store context server-side. Do not authorize tenancy
using a supplied tenantId, a hostname alone or an uploader ID. Multi-store rollout
is blocked until catalog, inventory, orders, users, storage prefixes and all
queries have a complete ownership design; CMS-only scoping cannot isolate shared
commerce tables.

Replace Lab process-memory preview tokens with durable, short-lived preview
sessions containing a hashed opaque token, actor/session binding, exact version/
release set, context and expiry. This may need a small `CmsPreviewSession` table
or an existing approved durable session store; neither exists for builder preview
today. Recheck role/session expiry/revocation and scope on reads, with no-store,
noindex and no token logging. Rate-limit creation and bound payloads.

Cookie topology must be designed explicitly: prefer a same-origin authenticated
Admin API proxy/preview route under `/api/v1` rendering shared presentation first.
For a true Storefront-host preview, use a one-time backend exchange and a
short-lived HttpOnly host-specific preview cookie. Do not widen the Admin session
cookie domain/path casually, expose the Admin session token to JavaScript, or
make a query token a reusable public draft URL. Preview reads saved immutable
draft versions; normal Storefront reads cannot accept preview version IDs.

Keep CSP, fixed provider origins, escaped text, safe rich-text handling, bounded
JSON/body reads and safe styles. Catalog dynamic resolvers expose only existing
public DTO fields; never internal cost prices, notes, credentials or draft catalog
items. Product structured data/metadata remain authoritative route output.

## J. Cache invalidation strategy

Start with current no-store CMS reads and request-scoped memoization. This avoids
introducing a stale-publication cache while correctness is being established.
It does not promise instant updates in already-open browser tabs or purge an
unrelated CDN/reverse proxy; deployment cache behavior needs verification.

Later consume the durable CmsPublicationEvent feed after transaction commit.
Process in sequence, invalidate dependency-derived tags/paths, and persist a
checkpoint only after all required invalidations succeed. Use bounded retries,
idempotency, monitoring and a dead-letter/reconciliation path. Cache failure
must not roll back a successful database publication or lose its durable event.

Proposed tags include scoped CMS document keys, release, template and design
versions. Immutable rendered versions may be cached; mutable publication pointers
need invalidation. Header/footer/global-design changes affect many routes, not
only the editor's active page. PAGE changes affect its URL, selected homepage,
metadata and sitemap. Unpublish/archive and scheduled publication must invalidate
the same dependencies as manual publish. Media/release dependency traversal must
also drive invalidation.

Installed Next documentation read:
`apps/storefront/node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md`.
It distinguishes `revalidateTag(tag,'max')` stale-while-revalidate from
`revalidateTag(tag,{expire:0})` blocking invalidation; single-argument use is
deprecated. Use immediate invalidation for withdrawal/security-sensitive pointer
changes, not stale-while-revalidate as an accidental correctness guarantee.
Implement a server-only authenticated revalidation endpoint with replay/rate
protection and trusted worker credentials. Do not expose it to browser clients.

Catalog price/stock changes are not CMS publication events. Keep purchase data
uncached or within an explicitly approved short catalog policy and preserve
server checkout revalidation. Product visibility/deletion, sale boundaries,
inventory, categories and approved reviews need their own dependency signals
before introducing long-lived cached dynamic output.

## K. Staged migration and rollback

1. **Read-only preflight:** verify deployed schema/immutable triggers, publication
   pointers, asset availability, backups, active schedules and known baseline
   test failures. Do not run the scheduled publisher as an audit command.
2. **Readers/contracts first:** deploy shared contract/adapter tests and dual
   legacy/visual readers behind flags. Publish no visual content yet. Deploy
   format-write guards before an old editor could encounter a visual draft.
3. **Custom-page pilot:** explicitly convert a copied/new key into a visual draft;
   existing published source stays untouched. Compare canonical/legacy output,
   metadata, media, accessibility and actual mobile behavior. SUPER_ADMIN opts
   into publication after review.
4. **Gradual pages:** migrate individual custom pages through new immutable
   versions or temporary pilot keys. Keep a conversion report, original version
   IDs and asset mappings; never bulk rewrite immutable legacy JSON. Unsupported
   legacy blocks remain legacy or block conversion with a clear explanation.
5. **Homepage:** preserve original legacy home document/key and builder. Prefer a
   separate visual home key during pilot; change SITE_SETTINGS.homePageKey only
   as an explicit reviewed publication. Record the original settings version.
   Rollback republishes that settings version, leaving both page histories intact.
6. **Persistent design/templates:** additive migrations after approval, then
   published release composition. Introduce header/footer first, followed by
   shop/category/search/404, and product templates after commerce parity gates.
7. **Operational readiness:** cache worker, media cleanup/jobs, alarms and actual
   fresh production build/security verification before wider rollout.

For same-key conversion, rollback republishes the retained legacy version using
current revision CAS. For release composition, rollback is a new atomic release
restoring approved dependency versions. Keep a documented last-good release and
settings version. Do not remove a visual reader or roll back to a binary that
cannot decode currently published formats: first republish compatible versions
or enable an explicitly configured legacy route/release override. A simple flag
off is not a safe fallback if the only current publication is visual.

No rollback drops new tables/enum values or deletes media/history. Retain dual
readers for the rollback window. Keep shared header/footer changes separately
opted in so page rollback does not accidentally change cart/checkout presentation.
Distinguish never-configured pages from intentionally withdrawn/disabled routes;
the current public 404 conflates missing and withdrawn documents. New resolution
must not use that ambiguity to show an unrelated fallback after withdrawal.

## L. Proposed implementation phases and exact files

All **new** paths below are proposals, not files created in this audit.

| Phase | Proposed files / existing extension points | Acceptance gate |
| --- | --- | --- |
| 8B Contract and adapters | New `packages/visual-document/{index.ts,registry.ts,validation.ts,migrations.ts}`; new `apps/admin/src/components/visual-builder/puck-adapter.ts`; extend `apps/api/src/cms/cms-validation.ts`, `cms-schema.ts` | Round-trip all widgets, byte/depth/node bounds, unknown fields, unsafe URLs, legacy compatibility; no production writes |
| 8C Safe page lifecycle | Extend `apps/api/src/cms/{cms.controller.ts,cms.dto.ts,cms.service.ts,cms.module.ts}`; new `cms-visual.controller.ts`; new `apps/admin/src/app/cms/visual/pages/[key]/page.tsx`; new production editor persistence adapter; add format guard in `components/cms/cms-workspace.tsx` | Revision races, idempotency, immutable restore, exact-version publish, permissions, old Homepage Builder still works |
| 8D Persistent media | Extend `apps/api/src/cms/cms-media.controller.ts`, `media/{media-storage.service.ts,s3-media-storage.service.ts,media.module.ts}`; new `media/video-processing.service.ts`; extend `scripts/cleanup-media.ts`; `prisma/schema.prisma` after approval | Signature/decode/codec/size tests, staged/private processing, concurrent delete/publish protection, cleanup failures/retries, asset mapping |
| 8E Storefront pilot | New `packages/visual-renderer/`; extend `apps/storefront/src/lib/cms.ts`, `app/page.tsx`, `app/[key]/page.tsx`; retain `components/cms-sections.tsx`; new `components/visual-page.tsx`; update sitemap/metadata dispatch | Published-only rendering, empty vs absent vs outage, native RSC, accessibility, 1280/768/390, actual HTTP status and fresh production build |
| 8F Design/template releases | New `apps/api/src/cms/{cms-release.service.ts,cms-template-resolver.ts}`; extend `cms-scheduler.service.ts` lifecycle integration; new production theme/design managers; extend StoreFrame in `apps/storefront/src/app/layout.tsx` through a trusted route composition boundary | Deterministic conditions, conflict races, dependency publication/unpublish, coherent release rollback, no double header/footer |
| 8G Dynamic commerce widgets | New Storefront `components/visual-commerce/` and shared selection adapter; reuse `product-overview.tsx`, `product-purchase.tsx`, `lib/cart.ts`; reviewed public DTO additions in `apps/api/src/catalog/storefront.controller.ts` and `storefront/lib/storefront.ts` | Variant price parity, approved-review summaries, catalog visibility, stock/quantity limits, cart/checkout/order regressions; no builder price/stock authority |
| 8H Cache/operations/rollout | New `apps/api/src/cms/cms-cache-worker.service.ts`; new `apps/storefront/src/app/api/cms-revalidate/route.ts`; durable checkpoint/job/preview models as approved; deployment runbooks | Feed replay/restart, multi-instance invalidation, rollback drill, scheduled publish/revocation, observability and fresh production route tests |

Production editor code may reuse audited presentation/palette behavior from
`apps/admin/src/components/builder-lab/`, but not Lab localStorage adapters,
`apps/admin/src/lib/builder-lab-media.ts`, Lab preview memory tokens, development
auth fixtures or relaxed fixture contexts. Keep Lab routes/proxy gates intact;
do not make production integration by removing their development-only protection.

Required testing includes shared-contract unit/fuzz cases; real PostgreSQL
transaction/constraint tests in an isolated test database; save/publish/schedule/
restore races; role/CSRF/preview-session and scope negatives; media cleanup/
quarantine/decode tests; draft-leak/cache-withdrawal tests; native browser editor
and Storefront journeys; metadata/404/SEO checks; and cart/checkout/order parity.
Preserve existing Builder Lab Node/browser/typecheck/lint suites and separately
record historical storefront/Admin CMS baseline failures. Run a fresh production
build for this integration: earlier Step 7 smoke used an older isolated build.

This audit ran source inspection only. No application tests, migrations, schedule
commands, upload requests or publication actions were executed. Approval is
required before implementing Phase 8B or any production integration.

## Progress addendum — Step 8C Phase 0, 2026-11-14

The architecture above is the historical Step 8A proposal. Step 8B has since
implemented the canonical contract, explicit Puck adapters and API format / visual
publication safeguards; see `builder-visual-document-contract.md` for its actual
verification. Earlier statements that the current validator rejects all visual
documents are superseded by that implementation. Production editing, persistent
design/template releases and the canonical Storefront reader remain unimplemented.

Step 8C Phase 0 rechecked the current source without application changes or test
execution. The detailed audit, API/database proposals, security gaps, exact files
and bounded roadmap are in [Step 8C Phase 0](builder-production-step8c-audit.md).
Key blockers include native Puck prefixed IDs versus canonical UUIDs, synchronous
Lab save callbacks, Lab storage/panel coupling, unvalidated generic reads,
persistent asset capability gaps and absent durable retry/preview infrastructure.

Recommended next approval: dedicated manual visual draft API with validated
loads, explicit roles, CAS/history/restore and bounded requests; no schema change,
autosave, automatic legacy conversion or visual publication. Durable idempotency,
preview and media processing migrations require a separately reviewed exact
proposal. No production integration implementation starts during this audit.

## Progress addendum — Step 8C.1 manual draft API, 2026-11-14

The approved bounded implementation now provides dedicated authenticated visual
load/save, paginated immutable history, exact-version reads and restore-as-new-draft
using existing CmsDocument/CmsVersion infrastructure. Restore stays inside the
existing lock/CAS transaction and preserves publication/schedule pointers.
Canonical-only generic read guards and shared reserved-key checks prevent older
routes from bypassing new visual protections; legacy content behavior is retained.

The scoped JSON parser allows 220,000 transport bytes, retaining the canonical
200,000-byte limit and default parsers for other routes. Real HTTP tests cover
role/CSRF denials, legacy compatibility and regular/chunked 413 responses.
See [Step 8C.1 implementation and verification](builder-production-step8c1-draft-api.md)
for exact APIs/files, actual test results and limitations.

No database/schema migration, autosave, production UI, Storefront renderer,
persistent media import, publishing or scheduling was enabled. Operation retry
idempotency, real PostgreSQL concurrency verification, durable preview/media and
later editor/rendering integration remain outstanding. Stop after Step 8C.1.

## Progress addendum — Step 8C.2 production draft editor, 2026-11-14

The dedicated `/cms/visual/pages/[key]` editor now loads the canonical draft API,
uses explicit Puck adapters, manually saves with revision CAS, retains conflicts,
and supports immutable version viewing and restore-as-new-draft. The existing
35-widget Lab editing shell is reused through an optional production adapter;
its temporary storage, media/library panels and preview endpoints stay isolated.
Legacy CMS pages containing visual content hand off to the new editor. Legacy
PAGE content and the old Homepage Builder remain on their original path.

Native Puck Type-UUID identifiers map deterministically to canonical UUIDs without
rewriting the canvas/history. Media references resolve through a persistent asset
catalog and picker, never Lab URLs. Site style bindings currently use the shared
default design while retaining local/global/inherited values; persistent production
design/template integration is still a later phase.

See [Step 8C.2 implementation and verification](builder-production-step8c2-editor.md)
for exact files, tests, fresh build evidence and remaining limitations. No autosave,
publishing/scheduling, Storefront renderer, database migration, upload backend or
commerce change is introduced. Stop after Step 8C.2.

## Remaining Step 8 implementation addendum

The historical Step 8C.2 boundary above is superseded by the user's subsequent
master-task authorization. The opt-in publication, production image management,
canonical Storefront rendering, site designs/templates/releases, live commerce
bindings and operational workers are described in
[the Step 8 integration report](builder-step8-integration.md). This does not
authorize deployment or claim production infrastructure readiness; external
video-processing/deployment gates are documented there.

The 2026-11-15 completion follow-up adds opt-in PAGE/template autosave, immutable
save-operation receipts, durable session-bound exact-version preview grants and
persistent library captions/original filenames. Two further additive migrations
were applied only to disposable PostgreSQL databases. The current report records
real database, production-artifact browser and fresh build results, including
remaining external video/deployment blockers. Its deployment guide describes
migration order and coherent feature flags. No live deployment is authorized.
