# Step 4 — DS Mart element library

The development-only Builder Lab now registers 35 widgets: the existing ten plus
25 additions. Puck stays at 0.24.0. There is no new dependency, database
migration, CMS publication change, production persistence, product binding or
Theme Builder.

## Catalog

| Category    | Additions                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| Text        | Rich Text, Highlight Text, Blockquote, Icon List, Numbered List                                           |
| Media       | Video, YouTube Embed, Vimeo Embed, Image Gallery, Image with Caption                                      |
| Interactive | Accordion, Tabs, Icon Box, Counter, Badge                                                                 |
| Marketing   | Feature Card, Testimonial, Testimonial Grid, Call to Action, Pricing Card, FAQ Section, Trust Badge Group |
| Layout      | Advanced Container, Responsive Grid, Flex Layout                                                          |

The existing Section, Container, Columns, Grid, Heading, Paragraph, Image,
Button, Divider and Spacer remain. Layout additions provide height/alignment,
explicit breakpoint columns, and flex distribution/wrapping instead of replacing
them. The palette includes descriptions, readable labels, aliases, category
icons and focusable widgets. Enter/Space inserts a focused widget into the
selected slot or page. Pointer dragging continues through native Puck
`Drawer.Item` sources.

## Presentation and properties

- All widgets use the common bounded background/color, padding/margin, border,
  radius, shadow and responsive-visibility fields. Inspector tabs group
  registered fields; unsupported controls are not fabricated.
- Rich Text intentionally uses a small safe grammar: `**bold**`, `*italic*` and
  backtick code, plus font size, alignment and percentage line height. It
  renders React text/nodes, never arbitrary HTML, CSS or scripts.
- Highlights expose before/highlight/after text and a validated highlight color.
  Lists expose editable items, icons or starting numbers, and spacing.
- Video exposes file URL, optional poster, aspect ratio, controls and muted-only
  autoplay with playsInline. YouTube/Vimeo expose validated provider URL, title
  and aspect ratio; canonical fixed-provider iframe sources are generated.
- Gallery images expose source, alternative text and caption, columns, fit and
  spacing. Captioned images expose a bounded width.
- Accordion/FAQ use accessible native details/summary, editable
  questions/answers, initial expanded index and icon position. Tabs use an
  actual shared client component, ARIA tabs/panels, roving focus, Arrow/Home/End
  keys and initial index. The initial index remounts tab state when edited;
  removing items safely clamps it.
- Icon boxes, badges, feature cards and trust groups use a bounded static Lucide
  icon set. Counter is an honest static display number, with prefix/suffix/label
  and font size; there is no decorative animation toggle.
- Testimonials expose name, text, optional avatar, rating and plain/card design.
  The grid adds editable reviews, columns and gap. Pricing is display-only test
  copy with title, description, feature list and CTA; it never supplies commerce
  prices. CTA supports stacked/inline presentation and a validated link.
- Advanced Container adds maximum width, minimum height, gap and alignment.
  Responsive Grid has desktop/tablet/mobile columns. Flex Layout exposes
  direction, justification, alignment and wrapping; it stacks on mobile.

Collections use native bounded Puck array fields with editable records,
summaries and deliberate empty states. Only layout widgets expose slots, so
text/card/media widgets cannot acquire arbitrary block children. Block children
always render in valid block containers; collection answers and captions stay
escaped text.

## Shared rendering and responsive rules

`config.tsx` composes old and new definitions. `foundation.ts` holds shared
style and URL helpers; `elements.tsx` holds shared renderers and scoped CSS. The
editor and authenticated native Next preview consume this same config. The small
interactive module provides Tabs and an event boundary for Tabs/Accordion/FAQ.
Its props are serializable; browser APIs execute only in interaction handlers.
Initial markup renders on the server. Tabs buttons stay disabled until hydration
is ready, preventing lost early clicks. The boundary stops widget clicks from
clearing Puck canvas selection and remounting nested slot state.

New grids use desktop above 1024px, tablet 641–1024px and mobile at most 640px.
Gallery/review grids cap tablet columns at two and stack to one on mobile.
Responsive Grid supports its explicitly selected mobile column count (one/two).
Existing two-column and simple-grid stacking at 640px is unchanged. Media stays
bounded to its container; CTA and flex layouts stack on mobile.

## Media and validation

The existing CMS media picker fetches `/admin/cms/media` and includes upload
controls. It was not coupled to the isolated lab. Media uses URL inputs instead;
no upload backend, production media write or production document call was added.

- URLs accept local root paths or parsed HTTPS URLs without credentials. Unsafe
  schemes, protocol-relative URLs, whitespace/control characters and backslashes
  are rejected. Optional avatar/poster can be empty.
- File video URLs must have MP4/WebM/Ogg path extensions. MIME type and remote
  availability are not probed. YouTube watch/embed/short links and Vimeo numeric
  video links are normalized to fixed privacy-enhanced YouTube/player Vimeo
  URLs.
- Unknown components/properties, invalid enums, out-of-range numbers, malformed
  collection records and unsafe nested media URLs are rejected before saving or
  server preview. Renderers also guard media/link URLs.
- Existing v1 documents retain compatibility and the same per-admin localStorage
  key. Limits remain 200 nodes, depth 12 and 200,000 serialized characters;
  collections additionally cap at 20 records each and 400 total records. Save
  now enforces the same size limit as restore, avoiding documents that could be
  saved but not reopened.
- Existing cookie, role, origin/header, preview ownership/expiry and production
  gates remain. No new endpoint or authentication mechanism exists.

## Changed files

- `apps/admin/src/components/builder-lab/foundation.ts` — extracted shared
  helpers, safe provider/file URL normalization.
- `apps/admin/src/components/builder-lab/elements.tsx` — 25 typed schemas,
  defaults, shared presentation and responsive CSS.
- `apps/admin/src/components/builder-lab/interactive.tsx` — accessible live
  Tabs.
- `apps/admin/src/components/builder-lab/catalog.ts` — descriptions and aliases.
- `apps/admin/src/components/builder-lab/config.tsx` — composed
  registry/categories.
- `apps/admin/src/components/builder-lab/document.ts` — bounded recursive
  collection validation, URL checks and symmetric save/restore size protection.
- `apps/admin/src/components/builder-lab/editor.tsx`, `lab.css` — searchable,
  keyboard-insertable catalog and appropriate inspector grouping.
- `apps/admin/scripts/verify-builder-lab.mjs`, `verify-builder-lab-browser.mjs`
  — preserved regression assertions plus new element lifecycle/security
  coverage.
- `apps/admin/scripts/builder-lab-fixtures.mjs` — shared trusted-source test
  loader extracted from the existing Node test; no runtime evaluation is exposed
  to users.
- `apps/admin/scripts/verify-builder-lab-elements-browser.mjs` and Admin
  `package.json` script — supplementary real-browser SSR presentation checks
  without a concurrent Next compiler.
- `apps/admin/next.config.ts` — only the existing opt-in low-memory test mode:
  disables the dev heap-threshold auto restart, allowing normal bounded-heap GC
  without losing temporary previews. Normal Admin configuration is unchanged.
- This report.

## Verification

| Check                                     | Result                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Builder Lab Node regression               | Passed: all 35 renderers, including the 25 additions           |
| Admin typecheck                           | Passed                                                         |
| Focused Builder Lab lint                  | Passed, zero errors/warnings                                   |
| Shared-renderer presentation browser test | Passed for all 35 widgets at 1280/768/390px                    |
| Full Builder Lab browser suite            | Passed with React Compiler annotation mode enabled             |
| Production protection smoke               | Passed using the existing Step 2B build; no fresh Step 4 build |

The final complete browser run passed all previous assertions and all 25 new
per-widget add, content/style/advanced edits, nested placement,
duplicate/delete, save/restore and unique descendant-ID checks. It also passed
searchable aliases, keyboard insertion, responsive grid desktop/tablet/mobile
column counts, all-new-widget mobile widths, gallery/review stacking, Tabs
click/arrow-key/focus behavior, native Accordion click/Enter, unsafe YouTube URL
rejection, and authenticated native Next rendering of every new widget.
Server-rendered Tabs hydrated and responded to clicks. No browser JavaScript
error was recorded.

The native RSC preflight exercises all 25 additions and hydrated Tabs before the
long editing matrix. Next development compilation can refresh the already-open
editor when this additional client/RSC module graph first compiles. The
preflight warms that graph before editor mutations, then reloads the clean
editor; the final modal preview assertions still run after all real edits. This
cold-development refresh remains a lab limitation: save the local document
before the first server preview and use Restore if development compilation
refreshes the editor. It is not production persistence or automatic restoration.

Two real interaction problems were found during verification and fixed: bubbled
widget clicks caused Puck's selection update to remount nested Tabs, and early
clicks could arrive before native server hydration. Shared event boundaries and
hydration-aware disabled Tab buttons fix these cases. Tests retain auto-retrying
state assertions and native labeled-field editing; textarea label queries
account for the default textarea text included by implicit labels.

The Node matrix covers all 35 renderers and all 25 new nested/edited round
trips, empty collections, safe rich text, provider URL normalization, invalid
properties/URLs, node/depth/size limits, legacy documents and existing
authorization/CSRF/ownership/production checks. The supplementary browser test
checks actual shared SSR HTML/CSS for all 35 widgets, real 1280/768/390px
viewports, responsive grid/gallery/review/flex layouts, mobile overflow, native
disclosures, video controls and canonical embed DOM. It does not replace the
full Next suite.

Early runs encountered Windows VirtualAlloc/commit failures, worker exits and
paging-file error 0x800705AF. After the user freed memory, full browser
verification completed successfully with the bounded settings below. No original
assertion was removed or suppressed. Only identified lab test workers were
cleaned up; user applications, machine memory settings and database state were
not changed.

External HTTPS media requests are blocked in browser tests. Canonical provider
URLs and player attributes are verified; third-party playback, remote MIME type
and media availability are not guaranteed. Rich Text supports only the
documented safe formatting grammar. Counter is static, pricing is
presentation-only, media is URL-based, and persistence remains local. No live
CMS integration, product binding, Theme Builder or new upload backend was added.

Earlier storefront lint (7 errors, 18 warnings), hero/product-gallery failures
and Admin CMS lint (18 errors, 13 warnings) remain the historical baseline.
Those unrelated suites were not rewritten or claimed fixed here.

Run sequentially from the repository root:

```powershell
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter admin test:builder-lab:elements-browser
corepack pnpm --filter admin typecheck
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_LOW_MEMORY='true'
$env:BUILDER_LAB_HEAP_MB='768'
corepack pnpm --filter admin test:builder-lab:browser
```

Step 4 is complete. Product integration and Theme Builder have not started.
