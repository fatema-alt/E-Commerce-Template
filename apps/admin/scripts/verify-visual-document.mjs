import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Render } from "@puckeditor/core/rsc";
import { load } from "./builder-lab-fixtures.mjs";
const { puckToCanonical, canonicalToPuck, importLabV1, editorTypes } =
  load("puck-adapter");
const { themeConfig } = load("theme-config");
const { validateVisualDocument } = await import("@commerce/visual-document");
const assetId = randomUUID(),
  context = {
    title: "DS Mart",
    seo: { noIndex: true },
    assetIdForUrl: () => assetId,
  };
for (const [type, def] of Object.entries(themeConfig.components)) {
  const data = {
    root: { props: { id: "root" } },
    zones: {},
    content: [
      {
        type,
        props: {
          ...structuredClone(def.defaultProps),
          id: randomUUID(),
          designMode: "global",
          designColor: "primary",
        },
      },
    ],
  };
  const canonical = puckToCanonical(data, context);
  const back = canonicalToPuck(
    canonical,
    () => "https://example.com/asset.mp4",
  );
  assert.deepEqual(puckToCanonical(back, context), canonical, type);
  assert.equal(canonical.tree[0].id, data.content[0].props.id);
  assert.equal(canonical.tree[0].type, editorTypes[type]);
  const invalid = structuredClone(data);
  invalid.content[0].props.unsafe = "extra";
  assert.throws(
    () => puckToCanonical(invalid, context),
    `${type} unknown prop`,
  );
  const media = new Map(),
    urls = new Map();
  const renderContext = {
    ...context,
    assetIdForUrl: (url) => {
      if (!media.has(url)) {
        const id = randomUUID();
        media.set(url, id);
        urls.set(id, url);
      }
      return media.get(url);
    },
  };
  const canonicalRender = puckToCanonical(data, renderContext);
  const renderedBack = canonicalToPuck(canonicalRender, (id) => urls.get(id));
  assert.equal(
    renderToStaticMarkup(
      React.createElement(Render, { config: themeConfig, data: renderedBack }),
    ),
    renderToStaticMarkup(
      React.createElement(Render, { config: themeConfig, data }),
    ),
    `${type}: shared presentation compatibility`,
  );
}
const initial = load("document").initialDocument;
assert.throws(() => puckToCanonical(initial, context), /ID/);
const imported = importLabV1(
  { format: "ds-mart-builder-lab", version: 1, data: initial },
  context,
  randomUUID,
);
validateVisualDocument(imported);
assert.deepEqual(
  puckToCanonical(
    canonicalToPuck(imported, () => "/uploads/cms/test.webp"),
    context,
  ),
  imported,
);
for (const source of [
  { ...initial, zones: { old: [] } },
  { ...initial, root: { props: { title: "discard me" } } },
  { ...initial, metadata: {} },
])
  assert.throws(() =>
    importLabV1(
      { format: "ds-mart-builder-lab", version: 1, data: source },
      context,
      randomUUID,
    ),
  );
assert.throws(() =>
  importLabV1(
    { format: "ds-mart-builder-lab", version: 2, data: initial },
    context,
    randomUUID,
  ),
);
assert.throws(() =>
  importLabV1(
    { format: "ds-mart-builder-lab", version: 1, data: initial },
    {},
    () => "invalid",
  ),
);
const image = {
  root: { props: {} },
  content: [
    {
      type: "Image",
      props: { ...themeConfig.components.Image.defaultProps, id: randomUUID() },
    },
  ],
};
assert.throws(() => puckToCanonical(image, { title: "Image" }), /mapping/);
image.content[0].props.src = "javascript:alert(1)";
assert.throws(() => puckToCanonical(image, context));
assert.throws(() => canonicalToPuck(imported, () => "javascript:alert(1)"));
assert.throws(() =>
  canonicalToPuck(imported, () => "/api/v1/builder-lab/media/temp.webp"),
);
console.log(
  "PASS: explicit adapters for 35 widgets + 21 theme elements, canonical round trips, nested UUID import, styles, assets, versions, unsupported fields/zones/root metadata and unsafe media rejection.",
);
