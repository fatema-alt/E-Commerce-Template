import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { load } from "./builder-lab-fixtures.mjs";
const require = createRequire(import.meta.url),
  cache = new Map();
export function loadVisual(name) {
  if (cache.has(name)) return cache.get(name);
  const path =
    name === "authenticated-fetch"
      ? "../src/lib/authenticated-fetch.ts"
      : `../src/components/visual-builder/${name}.${["config", "commerce-config", "commerce-preview"].includes(name) ? "tsx" : "ts"}`;
  const code = ts.transpileModule(
    readFileSync(new URL(path, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", code)(
    (id) =>
      id === "../builder-lab/config"
        ? load("config")
        : id === "../builder-lab/foundation"
          ? load("foundation")
          : id === "../builder-lab/design-rendering"
            ? load("design-rendering")
        : id === "./puck-adapter"
          ? load("puck-adapter")
          : id === "@/lib/authenticated-fetch"
            ? loadVisual("authenticated-fetch")
            : id.startsWith("./")
              ? loadVisual(id.slice(2))
              : require(id),
    compiled,
    compiled.exports,
  );
  cache.set(name, compiled.exports);
  return compiled.exports;
}
const { AssetCatalog, editorData, editorCanonical, canonicalEditorIds } =
  loadVisual("editor-document");
const { VisualDraftSession } = loadVisual("persistence");
const { VisualApiError, loadResponse, visualRequest } =
  loadVisual("visual-api");
const { productionConfig } = loadVisual("config");
const { puckToCanonical } = load("puck-adapter");
const { labConfig } = load("config");
const foundation = load("foundation");
const localAsset = `http://localhost:4000/uploads/cms/test.webp#cms-asset=${randomUUID()}`;
assert.equal(foundation.safeLabUrl(localAsset), false);
assert.equal(foundation.safePresentationMediaUrl(localAsset), true);
assert.equal(
  foundation.safePresentationMediaUrl(
    localAsset.replace("localhost:4000", "evil.example"),
  ),
  false,
);
assert.equal(
  foundation.safePresentationMediaUrl(
    localAsset.replace("/uploads/cms/", "/api/v1/builder-lab/media/"),
  ),
  false,
);
const assets = [
  { id: randomUUID(), url: "/uploads/cms/image.webp", mimeType: "image/webp" },
  { id: randomUUID(), url: "/uploads/cms/image.webp", mimeType: "image/webp" },
];
const catalog = new AssetCatalog("http://localhost:4000/api/v1", assets);
const source = {
  root: { props: {} },
  content: Object.entries(labConfig.components).map(([type, def]) => ({
    type,
    props: {
      ...structuredClone(def.defaultProps),
      id: randomUUID(),
      designMode: "global",
      designColor: "primary",
    },
  })),
};
const document = puckToCanonical(source, {
  title: "Canonical",
  seo: { title: "SEO", noIndex: true },
  assetIdForUrl: () => assets[0].id,
});
const loaded = {
  content: document,
  assets,
  revision: 1,
  version: 1,
  versionId: "v1",
  contentHash: "hash",
};
assert.deepEqual(
  editorCanonical(editorData(document, catalog).data, document, catalog),
  document,
);
assert.equal(
  Object.keys(productionConfig(assets, catalog).components).length,
  35,
);
const liveConfig = productionConfig(assets, catalog, true);
assert.equal(Object.keys(liveConfig.components).length, 54);
for (const [name, definition] of Object.entries(liveConfig.components).filter(([name]) => !Object.hasOwn(labConfig.components, name))) {
  const input = { root: { props: {} }, content: [{ type: name, props: { ...definition.defaultProps, id: randomUUID() } }] };
  const canonical = editorCanonical(input, document, catalog);
  assert.equal(canonical.registryVersion, 2);
  assert.deepEqual(editorCanonical(editorData(canonical, catalog).data, canonical, catalog), canonical, name);
  assert(!Object.hasOwn(canonical.tree[0].props, 'price'), 'no editable commerce price field');
}
const ids = editorData(document, catalog).data;
ids.content.forEach((n) => {
  n.props.id = `${n.type}-${n.props.id}`;
});
assert.deepEqual(editorCanonical(ids, document, catalog), document);
assert.deepEqual(
  canonicalEditorIds(canonicalEditorIds(ids)),
  canonicalEditorIds(ids),
);
const collision = structuredClone(ids);
collision.content[1].props.id = collision.content[0].props.id;
assert.throws(() => editorCanonical(collision, document, catalog));
const imageIndex = document.tree.findIndex((n) => n.type === "media.image");
const distinct = structuredClone(document);
distinct.tree.push({
  ...structuredClone(distinct.tree[imageIndex]),
  id: randomUUID(),
});
distinct.tree.at(-1).props.src.assetId = assets[1].id;
assert.deepEqual(
  editorCanonical(editorData(distinct, catalog).data, distinct, catalog),
  distinct,
  "same URL assets retain distinct IDs",
);
assert.throws(() => catalog.id("/api/v1/builder-lab/media/temp.webp"));
assert.throws(
  () =>
    new AssetCatalog("http://localhost", [
      { id: randomUUID(), url: "javascript:alert(1)" },
    ]),
);
const prefixedNested = {
  root: { props: {} },
  content: [
    {
      type: "Section",
      props: {
        ...labConfig.components.Section.defaultProps,
        id: `Section-${randomUUID()}`,
        content: [
          {
            type: "Heading",
            props: {
              ...labConfig.components.Heading.defaultProps,
              id: `Heading-${randomUUID()}`,
            },
          },
        ],
      },
    },
  ],
};
const nested = editorCanonical(prefixedNested, document, catalog);
assert.deepEqual(
  editorCanonical(editorData(nested, catalog).data, nested, catalog),
  nested,
);

const reordered = JSON.parse(
  JSON.stringify(document, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).reverse())
      : value,
  ),
);
assert.equal(
  new VisualDraftSession(
    "about",
    { ...loaded, content: reordered },
    catalog,
    async () => {},
  ).dirty,
  false,
  "JSON key order does not create false local edits",
);
let release,
  writes = 0;
{
  const attempts = [];
  const durable = new VisualDraftSession('about', { ...loaded, retrySafe: true, autosaveEnabled: true }, catalog, async (_path, _method, body) => {
    attempts.push(structuredClone(body));
    if (attempts.length === 1) throw new VisualApiError(0, 'Acknowledgement lost');
    return { revision: 2, version: 2, versionId: 'v2', contentHash: 'hash2' };
  });
  durable.title('Autosaved snapshot');
  await assert.rejects(durable.save(durable.data, 'autosave'));
  assert.equal(durable.retryAvailable, true);
  durable.title('New edit while blocked');
  await durable.retry();
  assert.deepEqual(attempts[0], attempts[1], 'retry reuses the exact operation/body/revision');
  assert.equal(attempts[0].reason, 'autosave'); assert.match(attempts[0].operationId, /^[0-9a-f-]{36}$/);
  assert.equal(durable.dirty, true, 'old acknowledgement cannot mark newer edits saved');
  assert.equal(durable.blocked, false);
  const conflict = new VisualDraftSession('about', { ...loaded, retrySafe: true, autosaveEnabled: true }, catalog, async () => { throw new VisualApiError(409, 'Conflict'); });
  conflict.title('Local work'); await assert.rejects(conflict.save(conflict.data, 'autosave'));
  assert.equal(conflict.blocked, true); assert.equal(conflict.retryAvailable, false); await assert.rejects(conflict.retry());
  let count = 0;
  const unchanged = new VisualDraftSession('about', { ...loaded, retrySafe: true }, catalog, async () => { count++; });
  await unchanged.save(unchanged.data, 'autosave'); assert.equal(count, 0);
}
const session = new VisualDraftSession(
  "about",
  loaded,
  catalog,
  async (_path, method, body) => {
    writes++;
    assert.equal(method, "PUT");
    assert.equal(body.expectedRevision, 1);
    await new Promise((r) => {
      release = r;
    });
    return { revision: 2, version: 2, versionId: "v2", contentHash: "hash2" };
  },
);
session.title("First edit");
const saving = session.save(session.data);
assert.equal(session.status, "Saving…");
await assert.rejects(session.save(session.data));
session.title("Edited during save");
release();
await saving;
assert.equal(session.revision, 2);
assert.equal(session.dirty, true);
assert.equal(writes, 1);
for (const status of [0, 409, 401, 403, 500]) {
  const failed = new VisualDraftSession("about", loaded, catalog, async () => {
    throw new VisualApiError(status, "Failed");
  });
  failed.title("Kept locally");
  const before = JSON.stringify(failed.data);
  await assert.rejects(failed.save(failed.data));
  assert.equal(failed.blocked, true);
  assert.equal(failed.revision, 1);
  assert.equal(JSON.stringify(failed.data), before);
  assert.equal(failed.document.title, "Kept locally");
}
const restored = new VisualDraftSession(
  "about",
  loaded,
  catalog,
  async (path, method, body) => {
    if (method === "POST") {
      assert.deepEqual(body, { sourceVersion: 1, expectedRevision: 1 });
      return { revision: 2, version: 3, versionId: "v3", contentHash: "hash3" };
    }
    assert.equal(path, "about/versions/3");
    return { ...loaded, version: 3, versionId: "v3" };
  },
);
restored.title("Local discarded by explicit restore");
await restored.restore(1);
assert.equal(restored.revision, 2);
assert.equal(restored.document.title, "Canonical");
assert.equal(restored.dirty, false);
const lostAfterRestore = new VisualDraftSession(
  "about",
  loaded,
  catalog,
  async (_path, method) => {
    if (method === "POST")
      return { revision: 2, version: 3, versionId: "v3", contentHash: "hash3" };
    throw new VisualApiError(404, "Missing");
  },
);
await assert.rejects(lostAfterRestore.restore(1));
assert.equal(lostAfterRestore.blocked, true);
for (const action of ["publish", "rollback", "schedule", "unpublish", "cancel-schedule"]) {
  let bodySent;
  const publishing = new VisualDraftSession("about", { ...loaded, lifecycleEnabled: true }, catalog, async (path, method, body) => {
    assert.equal(path, `about/${action}`);
    assert.equal(method, "POST");
    bodySent = body;
    return { revision: 2, publishedVersion: 1, version: 1 };
  });
  await publishing.lifecycle(action, 1, "2027-01-01T00:00:00.000Z");
  assert.equal(publishing.revision, 2);
  assert.equal(publishing.dirty, false);
  assert.equal(bodySent.expectedRevision, 1);
  assert.equal("version" in bodySent, ["publish", "rollback", "schedule"].includes(action));
  assert.equal("scheduledAt" in bodySent, action === "schedule");
}
const deniedPublication = new VisualDraftSession("about", loaded, catalog, async () => { throw Error("must not be called"); });
await assert.rejects(deniedPublication.lifecycle("publish"), /Save and reconcile/);
const failedPublication = new VisualDraftSession("about", { ...loaded, lifecycleEnabled: true }, catalog, async () => { throw new VisualApiError(409, "conflict"); });
await assert.rejects(failedPublication.lifecycle("publish"));
assert.equal(failedPublication.blocked, true);
assert.equal(failedPublication.revision, 1);
assert.throws(() =>
  loadResponse({
    content: document,
    revision: -1,
    assets,
    latestVersion: loaded,
  }),
);
const oldFetch = globalThis.fetch;
try {
  globalThis.fetch = async (_url, init) => {
    assert.equal(new Headers(init.headers).get("X-Commerce-Admin"), "1");
    assert.equal(init.credentials, "include");
    assert.equal(init.cache, "no-store");
    return new Response("{}", { status: 200 });
  };
  await visualRequest("about/draft", "PUT", {});
} finally {
  globalThis.fetch = oldFetch;
}
console.log(
  "PASS: production 35-widget adapters, deterministic nested UUIDs, distinct media IDs, safe assets, manual save acknowledgements/in-flight edits, conflict/outage isolation, exact restore and authenticated requests.",
);
