import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  registry,
  commerceRegistry,
  styleRules,
  validateVisualDocument,
  serializeVisualDocument,
  deserializeVisualDocument,
  migrateCanonicalDocument,
  preserveLegacyPage,
  safeUrl,
  assertSameDocumentFormat,
} from "../runtime/index.js";

test('registry 2 closed commerce bindings and bounded query budgets', () => {
  const make = (type, props) => ({ ...node(), type, props, slots: {} });
  const document = { ...page([]), registryVersion: 2 };
  for (const [type, definition] of Object.entries(commerceRegistry)) {
    const props = Object.fromEntries(Object.entries(definition.props).filter(([, rule]) => !rule.optional).map(([key, rule]) => [key, value(rule)]));
    if (type === 'commerce.product-grid') props.source = 'all';
    document.tree = [make(type, props)];
    assert.deepEqual(validateVisualDocument(document), document, type);
    assert.throws(() => validateVisualDocument({ ...document, registryVersion: 1 }), /Unsupported component/);
    document.tree[0].props.price = 1;
    assert.throws(() => validateVisualDocument(document), /Unknown/);
  }
  document.tree = [make('commerce.product-price', { source: 'selected' })];
  assert.throws(() => validateVisualDocument(document), /binding/);
  document.tree[0].props.productId = 'not-a-uuid';
  assert.throws(() => validateVisualDocument(document));
  document.tree = Array.from({ length: 21 }, () => make('commerce.product-price', { source: 'selected', productId: randomUUID() }));
  assert.throws(() => validateVisualDocument(document), /budget/);
  document.tree = Array.from({ length: 9 }, (_, index) => make('commerce.product-grid', { source: 'all', limit: index + 1, columns: 2 }));
  assert.throws(() => validateVisualDocument(document), /budget/);
});
function value(rule) {
  if (rule.type === "number") return rule.min ?? 0;
  if (rule.type === "enum") return rule.values[0];
  if (rule.type === "asset") return { assetId: randomUUID() };
  if (rule.type === "embed")
    return {
      provider: rule.provider,
      videoId: rule.provider === "youtube" ? "aqz-KE-bpKQ" : "76979871",
    };
  if (rule.type === "richtext")
    return { runs: [{ text: "Safe content", marks: ["bold"] }] };
  if (rule.type === "color") return "#123456";
  if (rule.type === "url") return "/shop";
  if (rule.type === "array")
    return [
      Object.fromEntries(
        Object.entries(rule.fields)
          .filter(([, r]) => !r.optional)
          .map(([k, r]) => [k, value(r)]),
      ),
    ];
  return "Example";
}
export function node(type = "text.heading") {
  const c = registry[type];
  return {
    id: randomUUID(),
    type,
    props: Object.fromEntries(
      Object.entries(c.props)
        .filter(([, r]) => !r.optional)
        .map(([k, r]) => [k, value(r)]),
    ),
    styles: {
      source: "local",
      values: Object.fromEntries(
        Object.entries(styleRules)
          .filter(([, r]) => !r.optional)
          .map(([k, r]) => [k, value(r)]),
      ),
      bindings: {},
    },
    slots: Object.fromEntries(Object.keys(c.slots).map((k) => [k, []])),
  };
}
export const page = (tree = [node()]) => ({
  format: "ds-mart-page",
  schemaVersion: 2,
  registryVersion: 1,
  title: "Example",
  design: { source: "site" },
  tree,
});
test("all 35 widgets and 21 design placeholders have strict neutral schemas", () => {
  assert.equal(Object.keys(registry).length, 56);
  for (const type of Object.keys(registry))
    assert.deepEqual(
      validateVisualDocument(page([node(type)])).tree[0].type,
      type,
    );
  assert(Object.isFrozen(registry));
  assert(Object.isFrozen(registry["text.heading"].props));
});
test("canonical serialization, SEO, version gates and legacy identity", () => {
  const doc = page();
  doc.seo = {
    title: "Title",
    description: "Details",
    noIndex: true,
    canonicalUrl: "https://example.com/about",
  };
  assert.deepEqual(
    deserializeVisualDocument(serializeVisualDocument(doc)),
    doc,
  );
  assert.deepEqual(migrateCanonicalDocument(doc), doc);
  const legacy = { title: "Original", sections: [] };
  let legacyCalls = 0;
  assert.deepEqual(
    preserveLegacyPage(legacy, (value) => {
      legacyCalls++;
      assert.deepEqual(value, legacy);
    }),
    legacy,
  );
  assert.equal(legacyCalls, 1);
  assert.throws(() =>
    preserveLegacyPage(legacy, () => {
      throw new Error("Legacy validation failed");
    }),
  );
  assert.throws(() => assertSameDocumentFormat(legacy, doc));
  for (const patch of [
    { format: "unknown" },
    { schemaVersion: 1 },
    { registryVersion: 99 },
    { root: {} },
    { zones: {} },
    { seo: { canonicalUrl: "javascript:alert(1)" } },
  ])
    assert.throws(() => validateVisualDocument({ ...doc, ...patch }));
  assert.throws(() =>
    assertSameDocumentFormat({ ...doc, registryVersion: 99 }, doc),
  );
});
test("nesting, slot compatibility, UUID uniqueness and node limits", () => {
  const outer = node("layout.section");
  outer.slots.content = [node("layout.columns")];
  outer.slots.content[0].slots.left = [node()];
  validateVisualDocument(page([outer]));
  const duplicate = structuredClone(outer);
  assert.throws(() => validateVisualDocument(page([outer, duplicate])));
  const invalid = node();
  invalid.slots.content = [];
  assert.throws(() => validateVisualDocument(page([invalid])));
  assert.throws(() =>
    validateVisualDocument(page(Array.from({ length: 201 }, () => node()))),
  );
  validateVisualDocument(page(Array.from({ length: 200 }, () => node())));
  const caseDuplicate = page();
  const upper = structuredClone(caseDuplicate.tree[0]);
  upper.id = upper.id.toUpperCase();
  caseDuplicate.tree.push(upper);
  assert.throws(() => validateVisualDocument(caseDuplicate));
  let root = node("layout.section"),
    cursor = root;
  for (let i = 0; i < 12; i++) {
    const next = i === 11 ? node() : node("layout.section");
    cursor.slots.content = [next];
    cursor = next;
  }
  validateVisualDocument(page([root]));
  cursor.type = "layout.section";
  cursor.props = {};
  cursor.slots = { content: [node()] };
  assert.throws(() => validateVisualDocument(page([root])));
  const bad = page();
  bad.tree[0].id = "heading-demo";
  assert.throws(() => validateVisualDocument(bad));
});
test("reject executable values, unsafe URLs, unknown fields, non-JSON values and invalid assets", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:image/png,abc",
    "//evil.test/x",
    "/%2fexample.com",
    "/%255cevil",
    "https://name:password@example.com",
    "/api/v1/builder-lab/media/file.webp",
    "https://example.com/white space",
  ])
    assert.equal(safeUrl(url), false, url);
  for (const patch of [
    { size: NaN },
    { size: Infinity },
    { size: -1 },
    { text: "<script>alert(1)</script>" },
    { text: "<img onerror=alert(1)>" },
    { html: "test" },
    { size: undefined },
  ]) {
    const d = page();
    Object.assign(d.tree[0].props, patch);
    assert.throws(() => validateVisualDocument(d));
  }
  for (const patch of [
    { background: "url(javascript:alert(1))" },
    { padding: 999 },
    { shadow: "custom" },
  ]) {
    const d = page();
    Object.assign(d.tree[0].styles.values, patch);
    assert.throws(() => validateVisualDocument(d));
  }
  const d = page([node("media.image")]);
  d.tree[0].props.src = { assetId: "not-a-uuid", url: "https://example.com" };
  assert.throws(() => validateVisualDocument(d));
  const u = page();
  u.tree[0].type = "constructor";
  assert.throws(() => validateVisualDocument(u));
  const cycle = page();
  cycle.extra = cycle;
  assert.throws(() => validateVisualDocument(cycle));
  const sparse = page();
  sparse.tree = new Array(1);
  assert.throws(() => validateVisualDocument(sparse));
});
test("UTF-8, collection and text bounds are independent", () => {
  const boundary = page(
    Array.from({ length: 40 }, () => node("text.paragraph")),
  );
  for (const n of boundary.tree) n.props.text = "";
  let room = 200000 - new TextEncoder().encode(JSON.stringify(boundary)).length;
  for (const n of boundary.tree) {
    const length = Math.min(room, 5000);
    n.props.text = "x".repeat(length);
    room -= length;
  }
  assert.equal(room, 0);
  assert.equal(
    new TextEncoder().encode(JSON.stringify(boundary)).length,
    200000,
  );
  validateVisualDocument(boundary);
  boundary.tree.at(-1).props.text += "x";
  assert.throws(() => validateVisualDocument(boundary));
  const d = page(Array.from({ length: 30 }, () => node("text.paragraph")));
  for (const n of d.tree) n.props.text = "ব".repeat(3000);
  assert(JSON.stringify(d).length < 200000);
  assert.throws(() => validateVisualDocument(d), /UTF-8/);
  const c = page([node("interactive.accordion")]);
  c.tree[0].props.items = Array.from({ length: 21 }, () => ({
    question: "Q",
    answer: "A",
  }));
  assert.throws(() => validateVisualDocument(c));
  const text = page();
  text.tree[0].props.text = "x".repeat(5001);
  assert.throws(() => validateVisualDocument(text));
});
