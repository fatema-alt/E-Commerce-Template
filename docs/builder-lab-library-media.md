# Step 7 — Template Library and Media Manager

Both workspaces are available in the left panel of `/cms/builder-lab` and the
existing Theme Builder editor. Puck remains 0.24.0. Production CMS documents,
publication, commerce services and database schemas are unchanged.

## Template library

`library-document.ts` defines a strict `ds-mart-template-library` v1 envelope.
The independent key is `ds-mart:builder-lab:library:v1:<admin-id>`. Forty user
templates, 200,000 characters per document and 1,000,000 per library are allowed;
existing node, depth, property, collection and URL validation still applies.
Unknown versions are rejected without overwriting saved data. Restore explicitly
loads saved templates. A saved library must be restored before further writes,
preventing an empty initial panel from silently replacing an existing library.
Browser quota failures preserve the previous saved value and visible library.

Seven full-page starters cover Ecommerce Homepage, Product Landing Page,
Campaign Landing Page, About Us, Contact Us, Shop Page and Category Page.
Ten sections cover Hero, Features, Benefits, Product Showcase, Product Grid,
Testimonials, Pricing, FAQ, CTA and Promotional Banner. They use the existing
widgets, optional global bindings and DS Mart sample copy. The hero/showcase
reuse the Admin's existing brand banner. Cards/pricing/contact copy are design
examples, with no live products, pricing or message submission.

Search and category filters include full pages, sections, theme documents and
My Templates. Users can save an entire page/theme document or the selected
nested tree, preview, duplicate and confirm deletion. Theme templates saved here
contain presentation documents, not assignment conditions; those remain the
responsibility of the existing Theme Builder manager.
Browse saved theme drafts explicitly reads this admin's existing Theme Builder
library for preview/copying, without changing its namespace or assignments.
Theme-specific insertion is disabled in the ordinary page editor; the active
theme registry also rejects incompatible template placeholders.

Full-page replacement requires explicit confirmation; cancellation leaves the
draft untouched. Sections can append, insert above/below the selected node, or
append into its selected slot. Every incoming descendant receives a fresh ID.
The complete cloned result is validated against the active editor registry
before dispatch, including compatible slots and template-type restrictions.
Existing content and global token bindings are preserved. Document changes use
the existing Puck history and local page/template save flow.

## Storage inspection and media isolation

The existing `apps/api/src/cms/cms-media.controller.ts` writes `CmsMediaAsset`
records and the production `cms` storage scope. `media-storage.service.ts`
provides local/S3 image storage and Sharp re-encoding; its scope union includes
products, categories and CMS, with no isolated Lab namespace or video contract.
The existing Admin media picker includes those production upload actions.
Connecting it would break this experiment's isolation.

The Lab therefore uses bounded process-memory objects, separate from all upload
directories, S3 and Prisma. Metadata and bytes are owner-bound and expire after
two hours. Restarting the development server loses them. Limits: 40 assets and
32 MB per owner, 64 MB total. Expired objects are removed on subsequent access;
deletion removes the object immediately. This is deliberately temporary storage,
not durable persistence. Saved documents retain references, so expired media
must be re-uploaded and reselected.

Sharp 0.34.5, already used by the API, is now an explicit Admin dependency at the
same exact version. No other application dependency is intentionally upgraded.
It fully decodes and re-encodes accepted images to WebP, strips metadata and
bounds output to 2000px. Inputs must be JPG/PNG/WebP, at most 5 MB, 32–8192px per
side and at most 32 megapixels; animated/multiple-page inputs are rejected.
Declared MIME must match the decoded format. SVG/HTML/executables and malformed
images are rejected. Filenames are sanitized display metadata, never paths.

Video support is intentionally narrower than URL-based Video widgets: at most
10 MB, progressive ISO-BMFF MP4 with H.264 video and optional AAC audio, maximum
3840×2160. Server validation checks bounded box structure, brands, tracks, sample
descriptions, dimensions, sample sizes, chunk offsets and internal data references.
External references, unsupported boxes/codecs and fragmented/extended-size files
are rejected. There is no server-side video codec decoder, transcoder or malware
scanner; structural validation does not guarantee every compressed frame will
play. The browser regression decodes a real checked-in CC0 MP4. Other supported
remote Video URL formats remain unchanged.

Uploads use bounded streaming reads instead of trusting Content-Length or
client MIME/filename. An object is removed if metadata persistence fails.
No partially committed object remains after a failed transaction. The regression
injects this failure into the same upload function.

## Authorization and integration

`/api/v1/builder-lab/media` lists/searches eight results per page and accepts raw
uploads. `/media/[id]` serves media with optional byte ranges, edits alt/caption
metadata and deletes objects. Every request rechecks the authoritative existing
Admin API session and ADMIN/SUPER_ADMIN role. Mutations require matching Origin/
Host and `X-Commerce-Admin: 1`. All routes are development-only and covered by
the existing production proxy prefix. Responses are private/no-store, nosniff
and same-origin resource policy; another owner receives no object.

The panel supports grid/list display, search, pagination, image/video preview,
dimensions, size, MIME, filename, alt/caption editing and insertion. Select a
compatible canvas/Navigator widget first, then choose the insertion target:
Image, Image with Caption, Gallery, Testimonial avatar, Video, file/embed poster
or Theme Logo. Gallery insertion appends a record; other targets change only
the relevant media fields. Invalid combinations leave the document untouched.
Alt/captions are copied where applicable; avatar and logo alt text are retained.
Embed posters render as an optional image before the live player.

New caption/avatar-alt/embed-poster/logo fields are optional for legacy v1
documents. Present values remain schema/URL validated. Shared presentation
renders them in both Puck and native Next server preview. Media URLs stay under
the existing cookie's `/api/v1` scope. No arbitrary HTML, scripts or CSS are
accepted.

## Verification

| Check | Final result |
| --- | --- |
| Builder Lab Node regression | Passed: original page/theme/design suites plus template/media contract and security matrix |
| Full combined native Next browser suite | Passed, exit 0, React Compiler annotation mode enabled |
| Targeted Step 7 browser suite | Passed separately, including account switching, Theme Logo and actual MP4 playback |
| Shared-renderer browser suite | Passed: all 35 widgets at 1280/768/390px |
| Global-design presentation suite | Passed: all 35 shared renderers, typography and local/global bindings |
| Supplementary Theme Manager UI/SSR | Passed; fixture authentication, not a replacement for native Next |
| Admin typecheck | Passed |
| Focused Builder Lab lint | Passed, zero errors/warnings |
| Production isolation smoke | Passed including media GET/POST/asset paths, using the existing Step 2B build |

There was no fresh Step 7 production build. That smoke verifies the existing
proxy's nested-prefix isolation; Node tests additionally exercise the new route
guards against the current source. It does not prove a fresh production compile.

Node coverage includes all 17 starter documents, page/section insertion modes,
nested ID regeneration, content preservation, round trips, invalid versions,
duplicate IDs, legacy optional media fields and invalid present values. It also
checks actual image decoding/re-encoding, MP4 structure, malformed/MIME/size/
dimension rejection, incompatible/unsafe media insertion, metadata, pagination,
cross-owner reads, role/outage handling, byte ranges, production gates and
rollback when the metadata persistence hook fails.

The complete browser run retains every previous editor/widget/theme/design
assertion. Step 7 adds preview, cancelled/confirmed replacement, full-document
and selected-tree saving, append without content loss, descendant IDs, duplicate/
confirmed delete, explicit restore and real account-switching isolation. Real
file input uploads image/video fixtures; tests exercise search, grid/list views,
pagination, alt/caption edits, insertion into all seven page-media widget types,
Theme Logo insertion, saved-theme browsing and authenticated native Next preview.
The uploaded image decodes at its actual dimensions; MP4 playback advances time
inside the server-preview iframe. No browser JavaScript error was recorded in
the successful full run. Screenshots were inspected from ignored test output;
light input styling and all four sidebar tabs are visible under Admin dark mode.

Early attempts found the installed Next Cache Components restriction on route
`runtime` exports, a developer status badge intercepting a pagination click and
a collapsed Navigator node in the new test setup. The route uses the existing
default Node runtime, and the fixture expands the tree before selecting its
child. Only the browser fixture sets `BUILDER_LAB_BROWSER_TEST=true` to hide the
Next status badge via documented `devIndicators: false`; compile/runtime error
reporting and all assertions remain enabled. Normal Admin settings are unchanged.
An earlier combined run lost its iframe during a development refresh; the final
unchanged-source combined run passed. No original assertion was removed.

Historical unrelated failures remain: storefront lint 7 errors/18 warnings,
hero slide-contract assertion, product gallery `null.src`, and Admin CMS lint
18 errors/13 warnings. Those unrelated suites were not rewritten or claimed fixed.

Run sequentially from the repository root:

```powershell
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter admin test:builder-lab:elements-browser
corepack pnpm --filter admin test:builder-lab:design-presentation
corepack pnpm --filter admin test:builder-lab:theme-ui
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_HEAP_MB='768'
$env:BUILDER_LAB_LOW_MEMORY='true'
corepack pnpm --filter admin test:builder-lab:browser
# Optional targeted diagnosis:
corepack pnpm --filter admin test:builder-lab:library-browser
# Existing isolated production build:
corepack pnpm --filter admin test:builder-lab:production
corepack pnpm --filter admin typecheck
corepack pnpm --filter admin exec eslint src/components/builder-lab src/app/cms/builder-lab src/app/api/v1/builder-lab src/lib/builder-lab-server.ts src/lib/builder-lab-media*.ts src/proxy.ts scripts/verify-builder-lab*.mjs scripts/builder-lab-fixtures.mjs next.config.ts
```

## Changed files

New files:

- `apps/admin/src/components/builder-lab/library-document.ts`,
  `library-panel.tsx`, `library.css`: contracts, starters, insertion and library UI.
- `apps/admin/src/components/builder-lab/media-document.ts`, `media-panel.tsx`:
  compatible field insertion and media UI.
- `apps/admin/src/lib/builder-lab-media.ts`, `builder-lab-media-auth.ts`:
  validation, bounded temporary storage, session/CSRF checks and streamed limits.
- `apps/admin/src/app/api/v1/builder-lab/media/route.ts`, `[id]/route.ts`:
  list/upload, metadata, private media serving/ranges and deletion.
- `apps/admin/scripts/verify-builder-lab-library.mjs`,
  `verify-builder-lab-library-browser.mjs`, `fixtures/flower.mp4`,
  `fixtures/README.md`: contract, real-upload and native media regressions.
- This report.

Modified files: `editor.tsx` adds the functional panels; `config.tsx`,
`elements.tsx`, `theme-config.tsx` share optional media presentation fields;
`document.ts` preserves legacy compatibility while validating present fields.
Existing fixture/Node/browser/production runners retain their assertions and add
the Step 7 matrix. Admin `package.json` adds Sharp and the optional
`test:builder-lab:library-browser` shortcut; `pnpm-lock.yaml` records the dependency.
`apps/admin/next.config.ts` adds only the opt-in browser-fixture badge setting.

Reversal removes these new modules/routes/tests and the editor panel branches,
then reverts only the optional media fields, dependency and runner additions.
Preserve Steps 2A–6 independently.

## Scope limits

Templates remain browser-local and explicitly restored; there is no account sync,
collaboration, import/export, production template registration or publishing.
Media is temporary memory storage, not a production upload service. Deleting or
expiring an object can break local references; documents are not rewritten.
The existing cold-development compilation refresh limitation remains: save
before first native preview and Restore if compilation refreshes the editor.

Step 7 is complete. Production CMS integration and live storefront publishing
have not started.
