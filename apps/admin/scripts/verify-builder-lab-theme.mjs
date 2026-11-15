import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Render } from "@puckeditor/core";
import { load } from "./builder-lab-fixtures.mjs";
const theme = load("theme-document");
const { themeConfig, placeholderLabels } = load("theme-config");
const { labConfig } = load("config");
const {
  validateDocument,
  initialDocument,
  serializeDocument,
  deserializeDocument,
  storageKey,
} = load("document");
let seq = 0;
const nextId = () => `theme-test-${++seq}`;
const templates = Object.keys(theme.templateTypes).map((type) => {
  const t = theme.createTemplate(type, `Test ${type}`, nextId);
  t.conditions = [theme.conditionOptions[type][0].value];
  return t;
});
const workspace = { ...theme.emptyTheme, templates };
assert.deepEqual(
  theme.deserializeThemeWorkspace(theme.serializeThemeWorkspace(workspace)),
  workspace,
);
assert.equal(
  Object.keys(labConfig.components).length,
  35,
  "base page registry unchanged",
);
assert.equal(Object.keys(themeConfig.components).length, 56);
assert.deepEqual(
  deserializeDocument(serializeDocument(initialDocument)),
  initialDocument,
);
assert.notEqual(theme.themeStorageKey, storageKey);
assert.notEqual(
  `${theme.themeStorageKey}:alice`,
  `${theme.themeStorageKey}:bob`,
);
for (const t of templates) {
  const html = renderToStaticMarkup(
    React.createElement(Render, {
      config: themeConfig,
      data: t.document,
      metadata: { themeContext: t.context },
    }),
  );
  assert(html.includes("data-lab-id"), `${t.type}: renderer`);
  const duplicate = theme.duplicateTemplate(t, nextId);
  assert.notEqual(t.id, duplicate.id);
  assert.deepEqual(duplicate.conditions, []);
  const ids = (nodes) =>
    nodes.flatMap((node) => [
      node.props.id,
      ...Object.entries(themeConfig.components[node.type].fields)
        .filter(([, field]) => field.type === "slot")
        .flatMap(([key]) => ids(node.props[key])),
    ]);
  const original = ids(t.document.content),
    copied = ids(duplicate.document.content);
  assert.equal(original.length, copied.length);
  assert(copied.every((id) => !original.includes(id)));
  assert.equal(new Set(copied).size, copied.length);
  theme.validateThemeWorkspace({
    ...workspace,
    templates: [...templates, duplicate],
  });
}
for (const [type, label] of Object.entries(placeholderLabels)) {
  const document = {
    root: { props: {} },
    content: [
      {
        type,
        props: {
          ...themeConfig.components[type].defaultProps,
          id: nextId(),
          text: `Edited ${label}`,
        },
      },
    ],
  };
  validateDocument(document, themeConfig);
  const html = renderToStaticMarkup(
    React.createElement(Render, {
      config: themeConfig,
      data: document,
      metadata: { themeContext: "productBag" },
    }),
  );
  assert(html.includes(`Edited ${label}`));
  assert(html.includes("Design placeholder"));
  assert(
    !html.includes("<button") && !html.includes("<form"),
    "commerce placeholders have no real actions",
  );
  assert.throws(
    () => validateDocument(document),
    "theme widgets cannot enter old page contract",
  );
}
const header = templates.find((t) => t.type === "header"),
  custom = templates.find((t) => t.type === "custom");
const specific = theme.duplicateTemplate(header, nextId);
specific.conditions = [{ scope: "custom", target: "" }];
const prioritized = { ...workspace, templates: [...templates, specific] };
theme.validateThemeWorkspace(prioritized);
assert.equal(
  theme.resolveTemplate(prioritized, "header", "custom").id,
  specific.id,
);
assert.equal(
  theme.resolveTemplate(prioritized, "header", "product").id,
  header.id,
);
const conflict = theme.duplicateTemplate(header, nextId);
conflict.conditions = header.conditions;
assert.throws(
  () =>
    theme.validateThemeWorkspace({
      ...workspace,
      templates: [...templates, conflict],
    }),
  /Conflicting/,
);
const productSpecific = theme.duplicateTemplate(
  templates.find((t) => t.type === "product"),
  nextId,
);
productSpecific.conditions = [
  { scope: "selected-product", target: "canvas-bag" },
];
assert.equal(
  theme.resolveTemplate(
    { ...workspace, templates: [...templates, productSpecific] },
    "product",
    "productBag",
  ).id,
  productSpecific.id,
);
assert.notEqual(
  theme.resolveTemplate(
    { ...workspace, templates: [...templates, productSpecific] },
    "product",
    "product",
  ).id,
  productSpecific.id,
);
const selectedCategory = theme.duplicateTemplate(
  templates.find((t) => t.type === "category"),
  nextId,
);
selectedCategory.conditions = [
  { scope: "selected-category", target: "accessories" },
];
assert.equal(
  theme.resolveTemplate(
    { ...workspace, templates: [...templates, selectedCategory] },
    "category",
    "categoryAccessories",
  ).id,
  selectedCategory.id,
);
const chosenProduct = theme.composeThemeDocument(
  { ...workspace, templates: [...templates, productSpecific] },
  templates.find((t) => t.type === "product").id,
  "productBag",
);
assert(
  chosenProduct.content.some(
    (node) =>
      node.props.id ===
      theme.scopedDocument(productSpecific).content[0].props.id,
  ),
  "composition uses the highest-priority product template",
);
assert(
  !chosenProduct.content.some(
    (node) =>
      node.props.id ===
      theme.scopedDocument(templates.find((t) => t.type === "product"))
        .content[0].props.id,
  ),
  "lower-priority active draft cannot override matching conditions",
);
const reservedRoot = structuredClone(initialDocument);
reservedRoot.content[0].props.id = "root";
assert.throws(() => validateDocument(reservedRoot));
const html = renderToStaticMarkup(
  React.createElement(Render, {
    config: themeConfig,
    data: theme.composeThemeDocument(workspace, custom.id, "custom"),
    metadata: { themeContext: "custom" },
  }),
);
assert(html.indexOf("Logo placeholder") < html.indexOf("Test custom"));
assert(html.lastIndexOf("Test footer") > html.indexOf("Test custom"));
const excluded = {
  ...workspace,
  templates: templates.map((t) =>
    t.id === header.id
      ? { ...t, conditions: [{ scope: "shop", target: "" }] }
      : t,
  ),
};
assert(
  !renderToStaticMarkup(
    React.createElement(Render, {
      config: themeConfig,
      data: theme.composeThemeDocument(excluded, custom.id, "custom"),
    }),
  ).includes("Logo placeholder"),
);
const request = { workspace, activeId: custom.id, context: "custom" };
assert.deepEqual(
  theme.deserializeThemePreview(theme.serializeThemePreview(request)),
  request,
);
for (const mutate of [
  (v) => (v.extra = true),
  (v) => (v.version = 2),
  (v) => (v.templates[0].status = "published"),
  (v) => (v.templates[0].id = "bad/id"),
  (v) => v.templates.push(structuredClone(v.templates[0])),
  (v) => (v.templates[0].name = ""),
  (v) => (v.templates[0].context = "actual-product-123"),
  (v) => (v.templates[0].conditions = [{ scope: "product", target: "" }]),
  (v) =>
    (v.templates[0].conditions = [{ scope: "entire", target: "actual-id" }]),
  (v) =>
    v.templates[0].document.content.push(
      structuredClone(v.templates[0].document.content[0]),
    ),
  (v) => (v.templates[0].document.content[0].props.onclick = "alert(1)"),
  (v) =>
    (v.templates[0].document.content[0].props.content[0].type = "ProductPrice"),
]) {
  const value = structuredClone(workspace);
  mutate(value);
  assert.throws(() => theme.validateThemeWorkspace(value));
}
assert.throws(() => theme.deserializeThemeWorkspace("{"));
assert.throws(() => theme.deserializeThemeWorkspace("x".repeat(1000001)));
assert.throws(() =>
  theme.validateThemePreview({ ...request, context: "live" }),
);
assert.throws(() =>
  theme.validateThemePreview({ ...request, activeId: "missing" }),
);
assert.throws(() => theme.validateThemePreview({ ...request, extra: true }));
const tooMany = {
  ...theme.emptyTheme,
  templates: Array.from({ length: 25 }, () =>
    theme.createTemplate("custom", "Draft", nextId),
  ),
};
assert.throws(() => theme.validateThemeWorkspace(tooMany));
const tooLarge = structuredClone(workspace);
const paragraph = {
  type: "Paragraph",
  props: {
    ...labConfig.components.Paragraph.defaultProps,
    id: "large",
    text: "x".repeat(5000),
  },
};
tooLarge.templates[0].document.content = Array.from({ length: 45 }, (_, i) => ({
  ...paragraph,
  props: { ...paragraph.props, id: `large-${i}` },
}));
assert.throws(() => theme.validateThemeWorkspace(tooLarge));
const previous = process.env.NODE_ENV,
  originalFetch = globalThis.fetch;
try {
  const { POST } = load("theme-route");
  const headers = {
    host: "localhost",
    origin: "http://localhost",
    "x-commerce-admin": "1",
    cookie: "commerce_admin_session=fixture",
  };
  const req = (h = headers, body = JSON.stringify(request)) =>
    new Request("http://localhost/api/v1/builder-lab/theme-render", {
      method: "POST",
      headers: h,
      body,
    });
  process.env.NODE_ENV = "production";
  assert.equal((await POST(req())).status, 404);
  process.env.NODE_ENV = "development";
  assert.equal(
    (await POST(req({ ...headers, origin: "https://evil.test" }))).status,
    403,
  );
  assert.equal((await POST(req({ ...headers, cookie: "" }))).status, 401);
  globalThis.fetch = async () =>
    Response.json({ user: { id: "alice", role: "STAFF" } });
  assert.equal((await POST(req())).status, 403);
  globalThis.fetch = async () =>
    Response.json({ user: { id: "alice", role: "ADMIN" } });
  assert.equal((await POST(req(headers, "{"))).status, 400);
  const response = await POST(req());
  assert.equal(response.status, 200);
  const { path } = await response.json();
  const token = path.split("/").at(-1);
  assert.equal(load("server").readLabPreview(token, "bob"), null);
  assert.deepEqual(
    theme.deserializeThemePreview(
      load("server").readLabPreview(token, "alice"),
    ),
    request,
  );
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  assert.equal((await POST(req())).status, 503);
} finally {
  globalThis.fetch = originalFetch;
  if (previous === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previous;
}
console.log(
  "PASS: Theme Builder eight types, 21 safe placeholders, strict workspace/conditions/limits, deterministic priority/composition, descendant IDs, legacy page isolation and authenticated owner-bound RSC preview contract.",
);

const collisionA = {
  ...header,
  id: "a_b",
  document: structuredClone(header.document),
};
collisionA.document.content[0].props.id = "c";
const collisionB = {
  ...header,
  id: "a",
  document: structuredClone(header.document),
};
collisionB.document.content[0].props.id = "b_c";
assert.notEqual(
  theme.scopedDocument(collisionA).content[0].props.id,
  theme.scopedDocument(collisionB).content[0].props.id,
  "length-delimited template prefixes cannot collide",
);
