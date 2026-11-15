# DS Mart Puck compatibility spike

This is an isolated development experiment, not a replacement CMS. No production
CMS document, schema, publication, product or order logic is changed.

## Run

Run Admin with its existing API/session configuration and open
`/cms/builder-lab`. The page only exists under `next dev`; production returns 404. ADMIN and SUPER_ADMIN sessions can edit. There is deliberately no sidebar
link to the lab.

`BUILDER_LAB_REACT_COMPILER=true` enables the installed React Compiler in
annotation mode for the lab's `use memo` components. Normal Admin compilation
remains unchanged when the flag is absent.

## Isolation and persistence

- Save/restore uses `ds-mart:builder-lab:v1:<admin-id>` in browser localStorage.
- The document envelope has a format identifier and version, with strict element,
  property, URL, numeric, depth, node-count and ID validation.
- Server preview POST is same-origin/CSRF-header protected and rechecks the
  existing API session and role. It stores a maximum of 20 owner-bound documents
  in process memory for five minutes. Restarting the dev server loses previews.
- The preview page rechecks the session/owner and renders `@puckeditor/core/rsc`
  as an actual Next Server Component. It uses the same presentation definitions
  and slot fields as the editor, without importing browser-only inspector code.
- The existing session cookie is scoped to `/api/v1`, so the preview endpoints
  are beneath that path. Admin and API must share the cookie hostname for this
  local experiment. No new authentication token or production persistence exists.
- Both preview endpoints and editor route are disabled outside development.
- A narrowly matched Next 16 `proxy.ts` returns production 404 responses before
  Admin layout streaming starts. `notFound()` alone in the existing streamed
  layout can return HTTP 200 with a 404 boundary; route-level guards remain too.
- The only AdminShell exception is the development-only, server-authenticated
  preview path, so its sandboxed HTML does not need client session hydration.

## Package and framework findings

Installed exactly `@puckeditor/core@0.24.0`. Its declared React peer is
`^18 || ^19`, and Node engine is `>=20`. The project uses Next 16.4.3,
React 19.3.0, Node 24 and Tailwind 4. Puck CSS is imported only by the lab editor;
the iframe uses Puck's supported host-style synchronization (including its
drop-zone styles) plus scoped canvas CSS shared with the server renderer.

Puck's broad Tiptap ranges initially resolved two extensions ahead of existing
Tiptap 3.32.0. Puck-only overrides pin `@tiptap/html` and
`@tiptap/extension-text-align` to 3.32.0 and its `happy-dom` to 20.8.9, satisfying
their peers without upgrading existing product-editor dependencies.

Slots replace legacy DropZones. Puck normalizes data with root ID `root` and an
empty legacy `zones` object; validation accepts those but rejects populated
legacy zones. Public rendering needs the slot fields in its config, not just
render functions.

Direct `react-dom/server` imports in App Routes are rejected by this installed
Next release. The spike therefore uses a native authenticated Server Component
page instead of bypassing that framework restriction.

The full-screen positioning must belong to the host around Puck, not only its
custom child layout. Otherwise the Puck root has incorrect drag bounds: palette
drags start but do not commit into iframe slots. The browser regression covers
the registered `drawer-item:Divider` foreground node and actual nested slot.
Native RSC preview uses `await connection()` before expiry checks, and allows
Next's scripts in its same-origin iframe so streamed Suspense content becomes
visible. The document definitions themselves use no browser APIs.

## Verification commands

From the repository root:

```powershell
corepack pnpm --filter admin test:builder-lab
corepack pnpm --filter admin test:builder-lab:browser
corepack pnpm --filter admin typecheck
# After building with NEXT_DIST_DIR=.next-builder-lab-build:
corepack pnpm --filter admin test:builder-lab:production
```

The browser runner starts its own fixture API and Next dev server, uses a
dedicated `.next-builder-lab` directory, and launches headless Edge. It writes no
database records and uses fixture sessions only. `BUILDER_LAB_BROWSER` can select
an installed Chromium executable. Run heavy checks sequentially on a machine
with limited memory/pagefile capacity.

## Existing baseline failures

Do not suppress or alter these to make this spike pass:

- Storefront lint: 7 errors and 18 warnings (Step 2A baseline).
- Storefront hero verification: slide-contract assertion failure.
- Product browser verification: gallery selector `null.src` failure.
- Before this spike, targeted Admin CMS lint had 18 errors and 13 warnings.

## Verified spike results

- Node regression suite passes all ten component renderers, nested serialization,
  root/element IDs, strict invalid input rejection, production gate, session and
  role authorization, origin/header protection, and preview ownership.
- Headless Edge passes the complete editor flow with React Compiler annotation
  mode enabled: nested add, text/color edits, native navigator selection,
  reorder, duplicate/delete, undo/redo, save/restore and descendant-ID regeneration.
- Actual iframe widths 1280/768/390 and one-column mobile stacking are verified
  through computed styles, rather than a resized parent div alone.
- Native Next server preview displays the same saved heading and nested columns.
- Pointer dragging from the element palette into an empty nested iframe slot
  commits the Divider into the serialized document.
- Admin TypeScript check passes.
- Lab lint passes; existing Admin CMS lint remains 18 errors and 13 warnings.
- The production webpack build with React Compiler enabled passes compilation,
  TypeScript and static generation.
- A running production-build smoke test verifies HTTP 404 for the editor,
  render POST and token preview page, with no editor UI in the response.
- Existing backend CMS suite: 53 passed, 11 database-dependent tests skipped.

## Files

New files are grouped beneath:

- `apps/admin/src/components/builder-lab/`: shared definitions, document validation,
  client editor, scoped styles.
- `apps/admin/src/app/cms/builder-lab/page.tsx`: development route gate.
- `apps/admin/src/app/api/v1/builder-lab/`: authenticated preview creation and RSC page.
- `apps/admin/src/lib/builder-lab-server.ts`: authoritative session lookup and
  bounded, owner-specific temporary preview storage.
- `apps/admin/src/proxy.ts`: only the two lab URL prefixes are matched.
- `apps/admin/scripts/verify-builder-lab*.mjs`: Node, browser and production checks.
- This report.

Modified files: Admin `package.json`, `next.config.ts`, `tsconfig.json` (Next-added
test output type paths), the narrowly scoped `admin-shell.tsx` preview branch,
root `package.json` (Puck-only peer overrides), and `pnpm-lock.yaml`.
Existing Step 2A working-tree changes are retained independently.

Early browser runs encountered Windows pagefile exhaustion and Next development
heap-threshold restarts. The successful full run uses a bounded 896 MB inherited
Node heap and runs sequentially with no concurrent build/typecheck. No user
processes or machine memory settings were changed.

## Scope limits

Ten prototype elements only: Section, Container, Columns, Grid, Heading,
Paragraph, Image, Button, Divider, Spacer. Columns has two slots; Grid supports
one to four columns. Both stack at 640px using real iframe media queries.
There is no live CMS publishing, commerce binding, reusable-template system,
full theme builder, production persistence, or storefront route integration.

Reversal consists of removing the lab routes/components/server helper/tests,
the lab-only AdminShell branch and compiler flag, the Puck dependency and its
three scoped overrides, and the lab-only proxy. Step 2A changes are independent
and must be preserved.
