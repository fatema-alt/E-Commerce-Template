# Step 3 — DS Mart Builder Lab interface

The development-only `/cms/builder-lab` remains an isolated local experiment.
There is no live CMS publishing, database migration, commerce binding or new dependency.

## Interface

- Native DS Mart toolbar with page context, undo/redo, actual iframe viewport
  controls, interactive preview, restore, save and document-derived saved status.
- Elements, Navigator and Templates panel navigation. Templates is an explicit
  empty state, with no insertion or persistence controls.
- Searchable icon-based widgets grouped into keyboard-expandable Layout and
  Basic categories. Widgets use Puck's registered `Drawer.Item` drag sources.
- Native hierarchical Puck outline retains selection, expansion and slot contents;
  selected-element actions retain move-up, duplication and deletion. Sections
  support inserting a sibling section above or below in the current slot.
- Content, Style and Advanced inspectors only show registered schema fields.
  Border radius belongs to Style; margin, padding and visibility to Advanced.
- Alignment, bounded border width and preset shadows affect shared presentation.
  Responsive visibility uses real iframe media queries: mobile is at most 640px,
  desktop is above 640px (including tablet). Existing column/grid stacking stays.
- Focus indicators, keyboard category toggling, Ctrl/Cmd+S local saving and Escape
  to close server preview supplement Puck's native interactions. Text inputs retain
  their normal editing shortcuts.
- Inspector/search fields keep the lab's light appearance under the existing
  Admin dark theme. The shared document background covers the iframe height.
  Chrome button styles are scoped to custom tools so native Puck tree/field
  controls retain their own layout.

Puck continues to own canvas outlines, hover/context controls, insertion/drop
indicators and nested drag behavior. No replacement overlay intercepts its events.
The toolbar waits for Puck 0.24's 250ms history coalescing window before allowing
history navigation. This fixes a reproduced rapid delete → undo → redo race where
the pending history record discarded the redo branch. Original undo/redo browser
assertions remain enabled.

## Compatibility and isolation

The four new presentation fields are optional when reading existing v1 documents.
New elements receive defaults; old documents render with equivalent defaults.
Unknown fields and invalid enum/border values are still rejected. LocalStorage
keys, owner-bound authenticated server previews and production route gates are
unchanged. No document is automatically restored or published.

Changed files in this phase:

- `apps/admin/src/components/builder-lab/editor.tsx`
- `apps/admin/src/components/builder-lab/lab.css`
- `apps/admin/src/components/builder-lab/config.tsx`
- `apps/admin/src/components/builder-lab/document.ts`
- `apps/admin/scripts/verify-builder-lab.mjs`
- `apps/admin/scripts/verify-builder-lab-browser.mjs`
- `apps/admin/next.config.ts` (opt-in test compilation memory settings only)
- This report.

The browser runner accepts `BUILDER_LAB_HEAP_MB` (default 896) for machines with
limited Windows commit/pagefile capacity. This only changes the test worker heap.
`BUILDER_LAB_VERBOSE=true` streams compilation output. On constrained machines,
`BUILDER_LAB_LOW_MEMORY=true` disables webpack's generated cache and enables Next's
documented webpack memory optimizations; normal Admin settings are unchanged.

## Limits

Only the existing ten widgets are available. Width/height and typography controls
are component-specific, not fabricated for every widget. There are no templates,
custom CSS, production persistence, Product Widgets, Theme Builder or CMS integration.
The page title is fixed context for the single temporary document, not a CMS title.

## Verification

- Builder Lab Node regression: passed, including the ten renderers, nested
  round trips, legacy v1 compatibility, new presentation styles, invalid field
  rejection and existing session/role/CSRF/ownership checks.
- Admin typecheck: passed.
- Focused Builder Lab lint: passed, including the isolated server helper, proxy,
  regression scripts and Next configuration.
- Production protection smoke: passed for all three URL surfaces using the
  existing Step 2B production build. This is not a fresh Step 3 production build.
- Browser assertions retain the previous full flow and add search, panel
  navigation, keyboard category toggling/saving, save status, inspector
  border/shadow, responsive visibility and adjacent section insertion.

The Step 2B results in `builder-lab-spike.md` are historical. Step 3 has separately
passed the full browser flow with React Compiler annotation mode enabled,
including actual 1280/768/390 iframe widths, mobile stacking, native navigator
collapse/expand/selection, nested additions, duplication and stable descendant
IDs, deletion/reordering, undo/redo, local save/restore, pointer drag into a slot,
and authenticated native server rendering. New search, panel, keyboard,
border/shadow and responsive visibility assertions also passed.
The final full run also passed the search/inspector light-background assertions
and real iframe document-height coverage after screenshot review. Screenshots
were inspected from the ignored `.next-builder-lab` output directory.

Early attempts encountered Windows commit/pagefile allocation failures and Next
memory-threshold restarts. No existing assertion was removed or suppressed.
The successful full run used these isolated test settings:

```powershell
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_HEAP_MB='896'
$env:BUILDER_LAB_LOW_MEMORY='true'
corepack pnpm --filter admin test:builder-lab:browser
```

Puck emits its existing `setData is expensive` advisory when restoring a local
document. Restore deliberately replaces this bounded temporary document; it is
not a test failure. No user process or machine memory setting was changed.

Existing storefront lint (7 errors, 18 warnings), hero contract and product
gallery browser failures, plus Admin CMS lint (18 errors, 13 warnings), are the
prior baseline. Those unrelated suites were not rewritten or claimed fixed here.
