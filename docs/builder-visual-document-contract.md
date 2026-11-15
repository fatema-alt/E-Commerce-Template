# Step 8B — Canonical visual document foundation

This phase implements contracts, explicit adapters and backend safety guards.
There is no production editor connection, Storefront visual reader, live visual
publishing, database migration, production data write or commerce change.
Puck remains 0.24.0; only local workspace dependencies were added.

## Contract

`packages/visual-document/` is framework-neutral. Its explicit registry covers
the existing 35 widgets and 21 design-only Theme Builder placeholders. Semantic
component names and structured slots are independent of Puck's document format.
The placeholders retain fixture semantics; they do not resolve real commerce.

The PAGE envelope uses `format: ds-mart-page`, `schemaVersion: 2` and
`registryVersion: 1`, with title, optional SEO, site design binding and a tree.
Nodes have stable UUIDs, semantic type, validated properties, explicit local /
global / inherited styles and declared slots. Media uses persistent asset UUIDs;
provider embeds use closed provider/video identifiers. Rich text uses text runs
and bounded bold/italic/code marks, never executable HTML.

Validation rejects unknown fields/components/slots, incompatible nesting,
case-insensitive duplicate IDs, unsafe URLs/styles, invalid assets, executable
values, non-finite numbers, non-JSON objects and lossy JSON properties. Limits:
200 nodes, depth 12 (root at zero), 200,000 UTF-8 bytes, 20 collection records per
field / 400 total and 5,000 characters per ordinary text field. Transport and
document limits are distinct. Tests cover the exact byte boundary and Bengali
multibyte overflow.

`migrateCanonicalDocument` validates the current version and rejects unsupported
versions. `preserveLegacyPage` requires the existing caller-provided legacy
validator and preserves legacy structure. No automatic version downgrade exists.
Generated `runtime/*.js` and declarations are committed alongside TypeScript;
rebuild them whenever contract sources change.

## Adapter and imports

`apps/admin/src/components/visual-builder/puck-adapter.ts` owns the explicit
editor/semantic mapping and both conversion directions. Nested slots, UUIDs and
style bindings round-trip. Puck history, metadata, root UI properties and populated
legacy zones are rejected rather than copied into permanent content. Empty
normalization zones and the normalized root ID are accepted.

Explicit Lab v1 import regenerates source IDs using a supplied UUID factory.
Media conversion requires supplied persistent asset mappings; no localStorage,
network fetching or process-memory media access occurs. Temporary Lab paths can
only be recognized as explicit import-map inputs, never canonical references or
resolved public URLs. Unknown widgets/properties and unsupported rich-text
representations throw errors instead of silently losing content. The current
markup-based editor cannot represent every possible valid marked-run AST.

## CMS integration safeguards

`validateCmsContent` dispatches PAGE content with its own format identifier to
the visual validator. Missing format remains legacy; the legacy schema and its
100 KB limit remain unchanged. Unknown visual formats fail closed.

Inside the existing locked draft transaction, `CmsService.draft` checks both
latest draft and current publication formats. Cross-format saves return conflict;
there is no implicit legacy-to-visual conversion endpoint. Manual publication,
rollback-through-publication, scheduling and scheduled execution reject visual
documents in this phase. Legacy lifecycle behavior remains available.

Existing revision CAS, immutable version creation, asset checks and role guards
are reused. No new endpoint or database field was introduced. Canonical drafts
are not connected to the Lab or public Storefront. HTTP body-size configuration
and a dedicated production editor/persistence API remain work for Step 8C.

## Exact files for Step 8B

New:

- `packages/visual-document/{index.ts,registry.ts,validation.ts,migrations.ts}`
- `packages/visual-document/{package.json,tsconfig.json,turbo.json,README.md}`
- `packages/visual-document/runtime/{index,registry,validation,migrations}.{js,d.ts}`
- `packages/visual-document/tests/contract.test.mjs`
- `apps/admin/src/components/visual-builder/puck-adapter.ts`
- `apps/admin/scripts/verify-visual-document.mjs`
- `apps/api/src/cms/visual-foundation.spec.ts`
- This report.

Extended:

- `apps/api/src/cms/{cms-validation.ts,cms-schema.ts,cms.service.ts}`
- `apps/admin/scripts/{builder-lab-fixtures.mjs,verify-builder-lab.mjs}`
- `apps/admin/package.json`, `apps/api/package.json`, `pnpm-lock.yaml` for the
  local workspace contract dependency. No third-party dependency was added.

Earlier Steps 2A–7 changes and unrelated working-tree edits remain independent.

## Verification

- Contract build and all five contract test groups passed.
- Existing Builder Lab Node regressions and new adapters passed. All 56 shared
  component outputs also match before/after conversion through React SSR.
- CMS tests: 59 passed, 11 database-dependent tests skipped. Database URL was
  explicitly cleared; the migration-running CMS wrapper was not used.
- Admin typecheck and API `tsconfig.build.json` typecheck passed.
- Focused adapter/script ESLint and CMS Oxlint passed.

- Full combined native Next browser suite passed, exit 0, with React Compiler
  annotation mode. It retains all existing editor, 25 expanded-widget lifecycle,
  Theme Builder, Design System and Template Library/Media assertions: nested
  drag/drop, Navigator, undo/redo, save/restore, actual responsive iframe widths,
  mobile stacking, per-admin isolation and authenticated native server previews.
  Real image/video upload and preview decoding passed. No browser JavaScript
  error was recorded. The adapter itself is covered by Node/SSR tests; it is not
  attached to a production editor UI.

The final full API typecheck fails with TS6059 from the existing
`src/cms/hero-slides.spec.ts` imports of Storefront files outside API `rootDir`.
Earlier seed-script errors no longer appear in the final run; this phase did
not edit that script. Whole-worktree whitespace checking reports an unrelated
trailing space in that seed file; the Step 8B tracked-file check passes.
Historical Storefront/Admin CMS baseline failures remain outside this phase.

No fresh production build or real PostgreSQL transaction/concurrency check is claimed.
The service regressions use transaction stubs; isolated database verification is
still required before production lifecycle rollout.

Step 8C, production publishing, persistent media import, dynamic commerce and
release integration require their later implementation phases.

## Reproduce

Run sequentially from the repository root:

```powershell
corepack pnpm --filter @commerce/visual-document build
corepack pnpm --filter @commerce/visual-document test
corepack pnpm --filter admin test:builder-lab
$env:CMS_TEST_DATABASE_URL=''
corepack pnpm --filter api exec vitest run src/cms
corepack pnpm --filter admin typecheck
corepack pnpm --filter api exec tsc --noEmit -p tsconfig.build.json
corepack pnpm --filter admin exec eslint src/components/visual-builder/puck-adapter.ts scripts/verify-visual-document.mjs scripts/builder-lab-fixtures.mjs
corepack pnpm --filter api exec oxlint src/cms/cms-validation.ts src/cms/cms-schema.ts src/cms/cms.service.ts src/cms/visual-foundation.spec.ts
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_HEAP_MB='768'
$env:BUILDER_LAB_LOW_MEMORY='true'
corepack pnpm --filter admin test:builder-lab:browser
```

Node worker/browser spawning requires an execution environment that permits
child processes. The initial sandboxed Node test returned `spawn EPERM`; rerunning
the unchanged test with that permission passed. No test was disabled for this.
