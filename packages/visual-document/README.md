# Visual document contract

Framework-neutral, versioned DS Mart PAGE contract. No React, Next, Puck or
application imports are permitted here. `registry.ts` is an explicit versioned
schema snapshot, not a schema inferred at runtime from editor controls.

Build with `corepack pnpm --filter @commerce/visual-document build` after changing
TypeScript. Commit the generated `runtime/` JavaScript and declarations together
with sources: API and Admin consume this distribution through package exports.
Run `corepack pnpm --filter @commerce/visual-document test` for contract tests.

`validateVisualDocument` returns a validated clone. Unknown formats, schema or
registry versions fail closed. `migrateCanonicalDocument` currently accepts only
schema 2 / registry 1; it does not invent migrations for unpublished historical
contracts. `preserveLegacyPage` delegates validation to the caller's existing
legacy validator and returns the legacy shape unchanged.

The Admin-only Puck adapter owns editor type mappings, import conversion and
media URL resolution. Persistent media references are asset UUIDs. Explicit Lab
imports require caller-supplied ID generation and persistent asset mapping; this
package never reads storage or fetches media. Rich text is structured escaped
text with bounded marks, not HTML.

Publishing visual documents remains disabled in the API during this foundation
phase. The 21 design-only theme placeholders are fixtures, not commerce bindings.
