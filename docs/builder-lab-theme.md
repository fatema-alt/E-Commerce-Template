# Step 5 — DS Mart Theme Builder Lab

The isolated `/cms/builder-lab/theme` workspace adds draft theme templates to the
existing Puck 0.24.0 experiment. A Theme Builder link appears in the page editor.
No production CMS documents, publishing, storefront routes, database schema,
commerce services or dependencies are changed.

## Templates and manager

Eight types are supported: Header, Footer, Single Product, Shop Archive, Category
Archive, Search Results, 404 Page and Custom Page. Each template has a strict ID,
name, type, draft-only status, Puck document, condition and fixture preview context.

The manager creates, filters, renames, duplicates, confirms deletion, edits and
previews templates. Changes save locally; Restore template library explicitly
loads this admin's saved library after a reload. Template editor Save/Restore
operates on the selected template. Quota/validation failures preserve the existing
saved library and surface a status message. There is no Publish control.

Duplicate templates receive a new template ID and fresh IDs in every nested slot.
Their conditions are cleared, so duplication cannot silently create an assignment
conflict. Existing page drafts keep their original document contract and key.

## Conditions

Each template has zero or one typed assignment. Unassigned drafts remain editable
but do not participate in composition. The available assignments depend on type:

- Header: Entire Website, Custom Pages only, Shop pages only.
- Footer: Entire Website, Product pages only, Custom Pages only.
- Single Product: All Products or one of two selected fixture products.
- Category Archive: All Categories or one of two selected fixture categories.
- Shop, Search, 404 and Custom Page: their corresponding route type only.

Priority is explicit: selected fixture (30), route type (20), entire website (10).
Equal-priority overlapping assignments of the same template type are rejected.
A specific assignment can override a broader one deterministically. Conditions
use only the finite mock route catalog; there is no lookup of live product or
category IDs. Shop means the shop route; category archives have their own route.

## Editing, fixtures and composition

The existing full-screen editor is reused through `LabDocumentEditor` and its
optional template adapter. Existing page mode retains its original toolbar,
local key, save/restore, history, navigator, nested slots and server preview.

Templates keep all 35 base widgets. Twenty-one specialized design-only elements
cover Logo, Navigation, Search, Account, Cart; product image/title/price/rating/
variant/add-to-cart/stock/description/related items; and archive heading/
description/card/grid/sorting/pagination/filters. They are restricted to suitable
template types. Every placeholder exposes real bounded style fields and an
editable design label. Fixture output is clearly labeled, with no forms, checkout
calls, real cart controls or commerce mutations.

Preview contexts include homepage, two sample products, shop, two categories,
search, custom page and 404. The editor selector updates actual Puck metadata and
fixture presentation inside the real iframe. Desktop/tablet/mobile controls and
existing responsive media queries are preserved.

During editing, the selected draft stays editable even if unassigned. Matching
shared header/footer documents appear around it; editing a Header/Footer shows
a mock page between the relevant regions. The manager's composition preview and
native server preview apply conditions and select the winning header, page and
footer for the mock route, falling back to a deliberate fixture page when no page
template matches. Composition prefixes element IDs with a length-delimited template ID,
preserving stable IDs without collisions between separate documents.

The manager composition preview uses Puck's actual interactive iframe. Native
server preview uses the existing authenticated Next Server Component page and
the same shared registry and fixture metadata. Existing Tabs/FAQ interaction
boundaries and hydration readiness are retained.

## Persistence and limits

- Namespace: `ds-mart:builder-lab:theme:v1:<admin-id>`.
- Envelope: `ds-mart-theme-lab`, version 1, templates array.
- Maximum 24 templates; 200 nodes and depth 12 per document.
- Maximum 200,000 serialized characters per template document, 1,000,000 for the
  entire workspace; existing collection limits still apply.
- Metadata, conditions, recursive IDs, component schemas, unknown properties,
  appropriate placeholders and size limits are validated before save or preview.
- Root component ID `root` is reserved and rejected for ordinary child nodes.
- Authenticated preview request `/api/v1/builder-lab/theme-render` accepts a strict
  workspace/active-template/context contract. It rechecks session/role and origin/
  CSRF header, then uses the existing owner-bound, expiring, bounded memory store.
- Editor, manager, render endpoints and token preview stay development-only. The
  existing proxy matches all nested Builder Lab paths and returns production 404.

## Files

New:

- `apps/admin/src/components/builder-lab/theme-config.tsx`: placeholder registry,
  mock contexts and presentation.
- `apps/admin/src/components/builder-lab/theme-document.ts`: strict contract,
  conditions/resolver, duplication and composition.
- `apps/admin/src/components/builder-lab/theme-manager.tsx`, `theme.css`: manager,
  template adapter, context selector and real iframe composition preview.
- `apps/admin/src/app/cms/builder-lab/theme/page.tsx`: isolated development route.
- `apps/admin/src/app/api/v1/builder-lab/theme-render/route.ts`: authenticated
  temporary server preview creation.
- `apps/admin/scripts/verify-builder-lab-theme.mjs`,
  `verify-builder-lab-theme-browser.mjs`: contract and browser regressions.
- `apps/admin/scripts/verify-builder-lab-theme-ui.mjs`: supplementary real manager,
  Puck iframe and shared React SSR/hydration checks using the repository's installed
  esbuild. Its authentication is a fixture adapter; it does not replace native
  Next or production protection checks, and installs no dependency.
- This report.

Modified:

- `editor.tsx`: reusable editor adapter, configurable registry/metadata, Theme link.
  The server preview sandbox permits presentation consistently with its existing
  validated provider embeds; other sandbox restrictions remain unchanged.
- `document.ts`: trusted registry parameter and reserved-root protection; default
  page registry remains unchanged.
- `elements.tsx`: disables remote playback on the existing Video element so the
  sandboxed preview does not attempt unsupported casting/presentation.
- Existing native preview page: render validated theme envelopes alongside the
  unchanged page-document path.
- Test fixture loader and existing Node/browser/production runners: retain prior
  assertions and include Theme Builder coverage. `--theme-only` runs the new
  browser flow separately for faster diagnosis; default mode still runs both.
- Admin `package.json`: optional `test:builder-lab:theme-browser` and
  `test:builder-lab:theme-ui` verification shortcuts; dependencies are unchanged.

## Verification

| Check                                           | Final result                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| Builder Lab Node regression                     | Passed: original 35 widgets and Theme Builder contract/security matrix      |
| Full combined Next browser suite                | Passed, exit 0, with React Compiler annotation mode                         |
| Native Theme-only browser suite                 | Passed separately; also covered by the final combined run                   |
| Supplementary Theme Manager UI/shared React SSR | Passed; fixture authentication, not a replacement for native Next           |
| Shared-renderer browser suite                   | Passed: all 35 widgets at 1280/768/390px                                    |
| Admin typecheck                                 | Passed                                                                      |
| Focused lab lint                                | Passed, zero errors/warnings                                                |
| Production protection smoke                     | Passed: five URL surfaces; existing Step 2B build, not a fresh Step 5 build |

Node coverage includes eight template types, 21 design placeholders, strict
validation/limits, deterministic priority/conflicts, composition order/exclusions,
selected product/category overrides, reserved root IDs, length-delimited ID
collision protection, recursive duplication, legacy page isolation and preview
session/role/CSRF/ownership/outage behavior.

The final full browser run retains the original page-editor assertions and all
25 Step 4 widget lifecycle tests. It passes nested drag/drop, navigator,
duplicate/delete/reorder, undo/redo, save/restore, actual responsive iframe widths,
mobile stacking, interactive Tabs/disclosures and native Next rendering. Theme
coverage passes creation of all eight types, rename, filter, confirmed deletion,
condition conflicts, context switching, conditional header/page/footer ordering,
mobile archive grids, local library restoration, per-admin isolation, unchanged
page storage, interactive composition and authenticated native RSC preview.
The final run recorded no browser JavaScript errors. Screenshots were reviewed;
manager inputs keep the lab's light appearance under the Admin dark theme.

Verification found a presentation permission mismatch between the outer preview
sandbox and existing provider embeds. The outer sandbox now permits presentation,
and file videos disable remote playback. A native sandboxed media/Tabs regression
covers the combination. A new test iframe initially sat behind fixed preview
content; positioning the fixture above it fixed that test harness error. No
application assertion was removed or suppressed.

Other early attempts encountered Windows memory/commit pressure, a 512 MB Next
heap exhaustion, cold-development refreshes and one selection timeout under an
experimental browser heap cap. The final successful combined run uses the normal
browser heap, a bounded 768 MB Next worker and sequential checks. No user apps,
machine memory settings or database records were changed.

Historical unrelated failures remain: storefront lint 7 errors/18 warnings,
hero slide-contract assertion, product gallery `null.src`, and Admin CMS lint
18 errors/13 warnings. Those suites were not rewritten or claimed fixed.

Run from the repository root, sequentially:

```powershell
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter admin typecheck
corepack pnpm --filter admin test:builder-lab:elements-browser
corepack pnpm --filter admin test:builder-lab:theme-ui
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_HEAP_MB='768'
$env:BUILDER_LAB_LOW_MEMORY='true'
corepack pnpm --filter admin test:builder-lab:browser
# Uses the existing isolated production build:
corepack pnpm --filter admin test:builder-lab:production
```

Focused lint:

```powershell
corepack pnpm --filter admin exec eslint src/components/builder-lab src/app/cms/builder-lab src/app/api/v1/builder-lab src/lib/builder-lab-server.ts src/proxy.ts scripts/verify-builder-lab*.mjs scripts/builder-lab-fixtures.mjs next.config.ts
```

## Limits

Everything remains a development prototype. Fixtures are static, conditions are a
bounded subset, saved libraries are browser-local and restored explicitly, and
there is no production template registration, publishing, commerce binding,
upload backend, Global Design System or database persistence. Development cold
compilation can refresh the editor; save drafts before native preview and restore
locally if that happens. Production smoke against an older build verifies proxy
path isolation only, not a fresh Step 5 production compilation.

Step 5 is complete. Global Design System and production CMS integration have not
started. Reversal removes the theme-specific routes, registry/manager/contracts,
styles and tests, then reverts the optional editor adapter and preview-envelope
branch. Preserve earlier Steps 2A–4 changes independently.
