# Step 6 - DS Mart Global Design System Lab

Development-only workspace: `/cms/builder-lab/design`. The page and Theme Builder
link to it. Puck remains 0.24.0. No dependency, migration, live CMS document,
published storefront setting, commerce service or storefront route is changed.

## Architecture and token model

`design-tokens.ts` is the single typed, validated model. The envelope is
`ds-mart-design-system`, version 1, with a maximum of 30,000 serialized characters.
Unknown/missing properties, invalid choices, unsafe color names/values, numeric
ranges, unordered spacing scales, container ordering and color references are
rejected. Dimensions use bounded integer pixels; line height uses percentages.
There is no executable CSS, JavaScript, external font loader or arbitrary unit.

- Colors: primary, secondary, accent, background, surface, heading, body text,
  muted text, border, success, warning and danger. Up to 12 custom named colors.
  Color picker and editable six-digit hex input update a shared live palette.
- Fonts: bounded system, Arial/Helvetica, Georgia/Times and UI-monospace/Consolas
  stacks. Primary and secondary families are reusable references.
- Typography: H1-H6, body, small, button and form-label tokens. Family, supported
  weight, transform and separate desktop/tablet/mobile size, line height and
  letter spacing are editable.
- Layout: narrow/global/wide container widths, section padding, content gap and
  an ordered six-step spacing scale, separately for each device.
- Buttons: primary, secondary, outline and text presets, including referenced
  colors, padding, borders, radius and bounded shadow presets.
- Cards: product/content presentation, padding, border, shadow and image radius.
- Forms: input height/radius, border and focus color/width, plus label typography.
  Shared sample inputs are editable and their focus style is functional.
- Borders/shadows: global width, radius, color reference and none/soft/raised.
- Responsive settings: mobile maximum 320-800px and tablet maximum 801-1280px.
  These drive responsive design typography/spacing. Existing widget stacking
  rules remain compatible; this phase does not replace their established media
  queries or turn the fixed editor viewport buttons into custom device presets.

## Rendering and integration

`design-rendering.tsx` decorates the trusted Puck registry without changing its
widget count, slots or presentation components. Page widgets and Theme Builder
placeholders share the adapter. Generated selectors target a validated element
ID beneath `.lab-design-scope`. Only explicitly bound properties receive scoped
rules; Admin and Puck chrome are not styled by the design tokens.

Optional schema fields distinguish:

- `local`: existing inline/component styles; also the default for old documents.
- `global`: use design tokens, with per-group local overrides for color,
  background, typography, spacing and border/shadow.
- `inherit`: take parent typography/color and a transparent background.

Typography roles and color token names can be chosen explicitly. Component
presets provide button/card/input presentation. Legacy numeric fields keep their
values; binding a group changes presentation rather than rewriting those values.
Switching that group back to local restores its existing styles. Unknown named
color bindings fall back to body/surface rather than producing unsafe CSS.
Container/global, narrow and wide width tokens can be selected independently.
An explicit spacing-scale selection overrides button/card preset padding.
Leaf-widget rules cover internal rich text, quotes, counters, prices, headings
and button typography; slot descendants retain their independent source choices.

All 35 widgets can opt in; appropriate theme placeholders can opt in too. Old
page and theme envelopes remain version 1, with optional binding fields only.
Page/template storage never receives the global token object.

Puck 0.24 traverses object-valued metadata using field names. A token object's
`content` card key can collide with slot fields. Therefore Puck metadata carries
the strictly validated design envelope as a JSON string; the shared renderer
reads it with the same validator. This avoids a Puck traversal error without
loosening document schemas or replacing Puck.

`design-samples.tsx` supplies the same typography, palette, button/card/input,
spacing/container and border previews to the live workspace and native Next
server preview. The live preview uses a real iframe and React portal, with actual
1280/768/390 viewport dimensions. Its content-box sizing keeps borders outside
those dimensions. Changes to a valid draft update immediately. Invalid drafts
show an error, disable Save and retain the last valid preview.

## Persistence and preview authorization

Separate namespace: `ds-mart:builder-lab:design:v1:<admin-id>`.

Save validates and writes this envelope, then notifies mounted bound editors.
Other tabs update via the browser storage event. Page and theme editors consume
the last saved design automatically; the Design workspace restores explicitly.
Unsaved design edits affect its live preview only. Reset changes the draft and
requires Save to update other editors. Quota errors are reported without changing
the saved status. Existing page/theme namespaces are untouched.

`/api/v1/builder-lab/design-render` validates a samples/page/theme preview envelope
(maximum 1,100,000 characters), tokens and existing document contract. It reuses
the authoritative session/ADMIN or SUPER_ADMIN role lookup, same-origin/header
protection, owner-bound expiring memory preview storage and existing native RSC
preview page. The preview uses a validated token snapshot; it never publishes.
All routes remain development-only and under the existing production 404 proxy.

## Files

New:

- `apps/admin/src/components/builder-lab/design-tokens.ts`
- `apps/admin/src/components/builder-lab/design-rendering.tsx`
- `apps/admin/src/components/builder-lab/design-client.ts`
- `apps/admin/src/components/builder-lab/design-preview.ts`
- `apps/admin/src/components/builder-lab/design-samples.tsx`
- `apps/admin/src/components/builder-lab/design-workspace.tsx`, `design.css`
- `apps/admin/src/app/cms/builder-lab/design/page.tsx`
- `apps/admin/src/app/api/v1/builder-lab/design-render/route.ts`
- `apps/admin/scripts/verify-builder-lab-design.mjs`
- `apps/admin/scripts/verify-builder-lab-design-browser.mjs`
- `apps/admin/scripts/verify-builder-lab-design-presentation.mjs`
- This report.

Modified: shared `foundation.ts`, `config.tsx`, `document.ts`, `editor.tsx`,
`theme-config.tsx`, `theme-manager.tsx`, existing native preview page, trusted test
loader, Node/browser/production runners and Admin package scripts. Earlier
Steps 2A-5 working-tree changes remain independent and are preserved.

## Verification

| Check                                         | Result                                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| Builder Lab Node regression                   | Passed: original page/theme suites and new strict design model/security tests |
| Full combined native Next browser suite       | Passed, exit 0, with existing React Compiler annotation mode enabled          |
| Global design presentation browser test       | Passed: real computed styles on all 35 widgets at 1280/768/390px              |
| Existing shared-renderer browser test         | Passed: all 35 original widget renderers and responsive layouts               |
| Existing supplementary Theme UI/SSR hydration | Passed                                                                        |
| Admin typecheck                               | Passed                                                                        |
| Focused Builder Lab lint                      | Passed, zero errors/warnings                                                  |
| Production route protection smoke             | Passed: seven URL surfaces, using existing Step 2B build                      |

The final full run preserves all original editor/widget and Theme Builder
assertions. It also passes color/custom-color editing, invalid draft rejection,
responsive typography, exact mobile iframe width, spacing, button/card/form
styles and focus, save/restore/reset, per-admin isolation, automatic updates in
a mounted page editor, preserved local/inherited styles, narrow width binding,
inner rich-text typography, Theme Builder binding and authenticated native Next
sample/page/theme previews. No browser JavaScript error was recorded.
A final Design-only native rerun also passed after retaining the theme preview's
context label; final typecheck and focused lint passed afterward.

The supplementary design presentation test verifies actual foreground color and
responsive typography for every widget, including internal rich text, quotes,
counters, prices and card headings. It also verifies narrow-width tokens and
explicit spacing overrides on button/card presets. It supplements the native
Next suite rather than replacing it. Screenshots were inspected from the ignored
`.next-builder-lab` output directory.

Verification corrected a real two-pixel iframe sizing error and added explicit
accessible names to token fields. Early test locator failures were corrected to
scope the validation alert away from Next's route announcer and inspect actual
swatch color. One long combined run timed out while opening the theme editor;
the final suite starts Design System checks in a fresh test page while preserving
the same context, sessions and localStorage. All assertions remain enabled.

Heavy browser checks run sequentially with a 768 MB Next test heap. No user app,
machine memory setting or database record was changed. Production smoke used the
existing isolated build; **no fresh Step 6 production build was run**. That smoke
verifies the prefix proxy's route isolation, not new production compilation.

Historical unrelated failures remain: storefront lint 7 errors/18 warnings,
hero slide-contract assertion, product-gallery `null.src`, and Admin CMS lint
18 errors/13 warnings. These suites were not rewritten, rerun or claimed fixed
in this phase.

Run sequentially from the repository root:

```powershell
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter admin typecheck
corepack pnpm --filter admin test:builder-lab:elements-browser
corepack pnpm --filter admin test:builder-lab:design-presentation
corepack pnpm --filter admin test:builder-lab:theme-ui
$env:NODE_OPTIONS='--max-old-space-size=128 --max-semi-space-size=2'
$env:BUILDER_LAB_HEAP_MB='768'
$env:BUILDER_LAB_LOW_MEMORY='true'
corepack pnpm --filter admin test:builder-lab:browser
# Optional isolated diagnostics:
corepack pnpm --filter admin test:builder-lab:design-browser
# Requires the existing isolated production build:
corepack pnpm --filter admin test:builder-lab:production
```

Focused lint:

```powershell
corepack pnpm --filter admin exec eslint src/components/builder-lab src/app/cms/builder-lab src/app/api/v1/builder-lab src/lib/builder-lab-server.ts src/proxy.ts scripts/verify-builder-lab*.mjs scripts/builder-lab-fixtures.mjs next.config.ts
```

## Limits

This remains an isolated prototype. Storage is browser-local, token adoption is
explicit, and server previews are temporary snapshots. There is no production
CMS integration, publishing, commerce binding, upload backend or database
persistence. Form/card/product examples are presentation samples. Existing widget
layout breakpoints remain in place alongside responsive token values. No external
font or third-party media availability is guaranteed by these tests.
Typography family/weight/transform are shared; size/line height/letter spacing
have per-device values. There is no collaborative editing, revision history or
multi-tab write-conflict resolution; the last explicit local save wins.

Step 6 is complete. Production CMS integration and live publishing have not
started. Reversal removes the design-only route, endpoint, modules and tests,
then the registry/editor/preview adapters. Preserve earlier phase changes;
new local drafts that adopted design bindings need those optional fields removed
before use with an older validator. Existing unbound v1 drafts stay compatible.
