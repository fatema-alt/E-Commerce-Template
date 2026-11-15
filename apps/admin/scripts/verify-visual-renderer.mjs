import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { load } from "./builder-lab-fixtures.mjs";
const { VisualDocumentRenderer } = load("renderer");
const require = createRequire(import.meta.url);
const installedRoot = new URL("../../../node_modules/.pnpm/", import.meta.url);
const installed = readdirSync(installedRoot).find((name) => name.startsWith("esbuild@"));
assert.ok(installed, "Repository esbuild is required for the dependency-boundary check");
const { buildSync } = require(fileURLToPath(new URL(`${installed}/node_modules/esbuild/lib/main.js`, installedRoot)));
const { labConfig } = load("config");
const { importLabV1 } = load("puck-adapter");
const assetId = randomUUID();
const render = (document) => renderToStaticMarkup(createElement(VisualDocumentRenderer, {
  document, assetUrlForId: () => "https://media.example.com/image.webp",
}));
for (const [type, component] of Object.entries(labConfig.components)) {
  const doc = importLabV1({ format: "ds-mart-builder-lab", version: 1, data: {
    root: { props: {} }, content: [{ type, props: { ...structuredClone(component.defaultProps), id: randomUUID() } }],
  } }, { title: type, assetIdForUrl: () => assetId }, randomUUID);
  const html = render(doc);
  assert.ok(html.includes(doc.tree[0].id), `${type} renders its stable node`);
  assert.ok(!html.includes("data-puck"), `${type} has no editor overlays`);
}
const doc = importLabV1({ format: "ds-mart-builder-lab", version: 1, data: structuredClone(load("document").initialDocument) }, { title: "Nested", assetIdForUrl: () => assetId }, randomUUID);
const html = render(doc);
const unchanged = JSON.stringify(doc);
const scoped = renderToStaticMarkup(createElement(VisualDocumentRenderer, { document: doc, idPrefix: 'release-1-header-', assetUrlForId: () => 'https://media.example.com/image.webp' }));
assert(scoped.includes(`data-lab-id="release-1-header-${doc.tree[0].id}"`));
assert.equal(JSON.stringify(doc), unchanged, 'composition scopes never rewrite persisted UUIDs');
assert.throws(() => renderToStaticMarkup(createElement(VisualDocumentRenderer, { document: doc, idPrefix: '\"]{color:red}' })), /scope/);
assert.match(html, /Your storefront/);
assert.match(html, /lab-columns/);
const rich = importLabV1({ format: "ds-mart-builder-lab", version: 1, data: { root: { props: {} }, content: [{ type: "RichText", props: { ...labConfig.components.RichText.defaultProps, id: randomUUID() } }] } }, { title: "Safe rich text" }, randomUUID);
rich.tree[0].props.text = { runs: [{ text: "<script>alert(1)</script>", marks: ["bold", "italic"] }] };
assert.throws(() => render(rich), /executable text/);
rich.tree[0].props.text = { runs: [{ text: "2 < 3 & বাংলা", marks: ["bold", "italic"] }] };
assert.match(render(rich), /<em><strong>2 &lt; 3 &amp; বাংলা/);
assert.ok(!render(rich).includes("<script>"));
assert.throws(() => render({ ...doc, registryVersion: 99 }));
assert.throws(() => renderToStaticMarkup(createElement(VisualDocumentRenderer, { document: doc, assetUrlForId: () => "/api/v1/builder-lab/media/temporary" })));
const bundle = buildSync({ entryPoints: [fileURLToPath(new URL("../../../packages/visual-renderer/src/renderer.tsx", import.meta.url))], bundle: true, platform: "node", format: "esm", write: false, metafile: true, external: ["react", "react/jsx-runtime", "lucide-react"] });
assert.ok(Object.keys(bundle.metafile.inputs).every((path) => !path.includes("@puckeditor") && !path.includes("apps/admin")));
console.log("PASS: canonical public rendering of 35 shared widgets, nested slots, stable IDs, safe structured rich text and no Admin/Puck runtime dependencies.");
