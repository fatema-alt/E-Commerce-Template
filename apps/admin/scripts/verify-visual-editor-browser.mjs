import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { commerceRegistry, validateVisualDocument } from "@commerce/visual-document";
import { load } from "./builder-lab-fixtures.mjs";

export function visualFixture(commerce = false) {
  const { labConfig } = load("config"),
    { importLabV1 } = load("puck-adapter");
  const assets = [
    {
      id: randomUUID(),
      url: "/uploads/cms/test.png",
      mimeType: "image/png",
      altText: "Persistent image",
    },
    {
      id: randomUUID(),
      url: "/uploads/cms/test.mp4",
      mimeType: "video/mp4",
      altText: "Persistent video",
    },
  ];
  const source = structuredClone(load("document").initialDocument);
  source.content.push(
    ...Object.entries(labConfig.components).map(([type, def]) => ({
      type,
      props: { ...structuredClone(def.defaultProps), id: randomUUID() },
    })),
  );
  const initial = importLabV1(
    { format: "ds-mart-builder-lab", version: 1, data: source },
    {
      title: "Production fixture",
      seo: { noIndex: true },
      assetIdForUrl: (url) => assets[url.endsWith(".mp4") ? 1 : 0].id,
    },
    randomUUID,
  );
  const publicProduct = { id: randomUUID(), name: 'Live public catalog product', slug: 'public-product', currency: 'BDT', price: '100', effectivePrice: '80', compareAtPrice: '120', availableStock: 3, description: '<p>Sanitized public product copy</p>', category: { id: randomUUID(), name: 'Public category', slug: 'public-category' }, images: [{ url: '/uploads/cms/test.png' }], variants: [{ id: randomUUID(), name: 'Available variant', price: '80', salePrice: null, availableStock: 3 }] };
  if (commerce) {
    const section = initial.tree.find((node) => node.type === 'layout.section'); assert.ok(section);
    section.slots.content = Object.entries(commerceRegistry).map(([type, definition]) => {
      const props = Object.fromEntries(Object.entries(definition.props).filter(([, rule]) => !rule.optional).map(([name, rule]) => [name, rule.type === 'enum' ? rule.values[0] : rule.type === 'number' ? rule.min : name === 'menuKey' ? 'main' : name === 'label' ? 'Search' : 'Search products']));
      if (type.startsWith('commerce.product-') && type !== 'commerce.product-grid') { props.source = 'selected'; props.productId = publicProduct.id; }
      return { id: randomUUID(), type, props, styles: { source: 'local', values: { background: '#ffffff', color: '#123456', padding: 8, margin: 0, radius: 0 }, bindings: {} }, slots: {} };
    });
    initial.registryVersion = 2; initial.tree = [section]; validateVisualDocument(initial);
  }
  const documents = new Map([["production-test", [initial]]]);
  let failNext = 0;
  const row = (content, version) => ({
    capabilities: { commerce },
    content,
    version,
    versionId: `v${version}`,
    contentHash: `hash${version}`,
    assets,
    createdAt: new Date().toISOString(),
  });
  return (req, res) => {
    const url = new URL(req.url, "http://fixture");
    if (commerce && url.pathname === '/api/v1/storefront/products') { res.end(JSON.stringify({ items: url.searchParams.get('source') !== 'selected' || (url.searchParams.get('ids') || '').split(',').includes(publicProduct.id) ? [publicProduct] : [], total: 1 })); return true; }
    if (commerce && url.pathname === '/api/v1/storefront/categories') { res.end(JSON.stringify([publicProduct.category])); return true; }
    if (commerce && url.pathname.endsWith('/reviews/summary')) { res.end(JSON.stringify({ total: 2, averageRating: 4.5 })); return true; }
    if (commerce && url.pathname === '/api/v1/storefront/cms/NAVIGATION/main') { res.end(JSON.stringify({ version: 1, content: { items: [{ id: 'menu', label: 'Shop catalog', href: '/shop' }] }, assets: [] })); return true; }
    if (commerce && url.pathname === '/api/v1/storefront/cms/SITE_SETTINGS/default') { res.end(JSON.stringify({ version: 1, content: { storeName: 'Public store branding' }, assets: [] })); return true; }
    if (url.pathname.startsWith("/uploads/cms/")) {
      res.setHeader("Content-Type", "image/png");
      res.end(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=",
          "base64",
        ),
      );
      return true;
    }
    if (url.pathname === "/api/v1/visual-fixture/control") {
      failNext = Number(url.searchParams.get("status"));
      res.end("{}");
      return true;
    }
    if (url.pathname === "/api/v1/visual-fixture/state") {
      res.end(
        JSON.stringify({
          versions: documents.get("production-test"),
          publication: "unchanged",
          assets,
          publicProduct: commerce ? publicProduct : undefined,
        }),
      );
      return true;
    }
    if (url.pathname === "/api/v1/admin/cms/media") {
      if (req.method === "POST") {
        void (async () => {
          assert.ok(req.headers.cookie?.includes("commerce_admin_session=admin"));
          assert.equal(req.headers["x-commerce-admin"], "1");
          assert.match(req.headers["content-type"], /^multipart\/form-data;/);
          let bytes = 0;
          for await (const chunk of req) bytes += chunk.length;
          assert.ok(bytes > 0 && bytes < 5 * 1024 * 1024);
          const uploaded = { id: randomUUID(), url: "/uploads/cms/uploaded.webp", mimeType: "image/webp", altText: "Uploaded image" };
          assets.push(uploaded);
          res.statusCode = 201;
          res.end(JSON.stringify(uploaded));
        })().catch(() => { res.statusCode = 400; res.end("{}"); });
        return true;
      }
      res.end(JSON.stringify({ items: assets, total: assets.length }));
      return true;
    }
    const assetMatch = /^\/api\/v1\/admin\/cms\/media\/([^/]+)$/.exec(url.pathname);
    if (assetMatch) {
      void (async () => {
        assert.ok(req.headers.cookie?.includes('commerce_admin_session=admin'));
        assert.equal(req.headers['x-commerce-admin'], '1');
        const index = assets.findIndex((asset) => asset.id === assetMatch[1]);
        if (index < 0) { res.statusCode = 404; res.end('{}'); return; }
        if (req.method === 'PATCH') {
          let source = ''; for await (const chunk of req) source += chunk;
          const body = JSON.parse(source); assert.deepEqual(Object.keys(body), ['altText']); assert.equal(typeof body.altText, 'string'); assert(body.altText.length <= 500);
          assets[index].altText = body.altText; res.end(JSON.stringify({ id: assets[index].id, altText: body.altText })); return;
        }
        assert.equal(req.method, 'DELETE');
        if (index < 2) { res.statusCode = 400; res.end('{}'); return; }
        const [removed] = assets.splice(index, 1); res.end(JSON.stringify({ id: removed.id, success: true }));
      })().catch((error) => { res.statusCode = 400; res.end(JSON.stringify({ message: error.message })); });
      return true;
    }
    const match = /^\/api\/v1\/admin\/cms\/visual\/pages\/([^/]+)(.*)$/.exec(
      url.pathname,
    );
    if (!match) return false;
    void (async () => {
      if (!req.headers.cookie?.includes("commerce_admin_session=admin")) {
        res.statusCode = 403;
        res.end("{}");
        return;
      }
      const [, key, suffix] = match;
      if (key === "legacy-test") {
        res.statusCode = 409;
        res.end("{}");
        return;
      }
      let versions = documents.get(key);
      const revision = versions?.length ?? 0;
      if (req.method === "PUT" || req.method === "POST") {
        if (req.headers["x-commerce-admin"] !== "1") {
          res.statusCode = 403;
          res.end("{}");
          return;
        }
        let text = "";
        for await (const chunk of req) text += chunk;
        const body = JSON.parse(text);
        if (failNext) {
          res.statusCode = failNext;
          failNext = 0;
          res.end("{}");
          return;
        }
        if (body.expectedRevision !== revision) {
          res.statusCode = 409;
          res.end("{}");
          return;
        }
        const content = validateVisualDocument(
          suffix === "/restore"
            ? versions[body.sourceVersion - 1]
            : body.content,
        );
        if (!versions) {
          versions = [];
          documents.set(key, versions);
        }
        versions.push(structuredClone(content));
        await new Promise((resolve) => setTimeout(resolve, 500));
        res.end(
          JSON.stringify({
            ...row(content, versions.length),
            revision: versions.length,
          }),
        );
        return;
      }
      if (!versions) {
        res.statusCode = 404;
        res.end("{}");
        return;
      }
      if (!suffix) {
        res.end(
          JSON.stringify({
            ...row(versions.at(-1), revision),
            revision,
            latestVersion: row(versions.at(-1), revision),
          }),
        );
        return;
      }
      if (suffix === "/versions") {
        const page = Number(url.searchParams.get("page") || 1);
        res.end(
          JSON.stringify({
            items: versions
              .map((content, i) => row(content, i + 1))
              .reverse()
              .slice((page - 1) * 10, page * 10),
            total: revision,
          }),
        );
        return;
      }
      const version = Number(suffix.split("/").at(-1));
      if (!versions[version - 1]) {
        res.statusCode = 404;
        res.end("{}");
        return;
      }
      res.end(JSON.stringify(row(versions[version - 1], version)));
    })().catch((error) => {
      res.statusCode = 400;
      res.end(JSON.stringify({ message: error.message }));
    });
    return true;
  };
}
export async function verifyVisualEditor(page, context, origin, apiOrigin) {
  const previewUrl = `${origin}/api/v1/cms/visual-preview/production-test/1`;
  assert.equal((await fetch(previewUrl)).status, 404, "guest cannot read saved drafts");
  assert.equal((await fetch(previewUrl, { headers: { Cookie: "commerce_admin_session=STAFF" } })).status, 404, "staff cannot read saved drafts");
  // Warm the native RSC/client graph before editor mutations, as in the Lab
  // preflight. Development compilation can refresh an already-open editor.
  const native = await context.newPage();
  const previewErrors = [];
  native.on("pageerror", (error) => previewErrors.push(error.message));
  const response = await native.goto(previewUrl);
  assert.equal(response.status(), 200);
  assert.match(response.headers()["cache-control"], /no-store/);
  assert.match(response.headers()["x-robots-tag"], /noindex/);
  await expect(native.locator(".lab-document")).toBeVisible();
  await expect(native.locator(".lab-document")).toContainText("Your storefront.");
  await native.close();
  assert.deepEqual(previewErrors, []);
  await page.reload();
  const labCalls = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/v1/builder-lab/")) labCalls.push(req.url());
  });
  const state = async () =>
    (await context.request.get(`${apiOrigin}/visual-fixture/state`)).json();
  const save = () =>
    page.getByRole("button", { name: "Save draft", exact: true }).click();
  const status = page.getByLabel("Save status", { exact: true });
  await expect(
    page.getByRole("button", { name: "Templates", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Render on server", exact: true }),
  ).toHaveCount(0);
  const frame = page.frameLocator(".lab-viewport iframe");
  await expect(frame.locator(".lab-document")).toBeVisible();
  const initial = (await state()).versions[0];
  const image = initial.tree.find((node) => node.type === "media.image");
  await expect
    .poll(() =>
      frame
        .locator(`[data-lab-id="${image.id}"] img`)
        .evaluate((img) => img.naturalWidth),
    )
    .toBe(1);
  assert.equal(initial.tree.length, 36);
  await page.getByLabel("Upload CMS image", { exact: true }).setInputFiles({
    name: "fixture.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1kAAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.getByRole("status").filter({ hasText: "Uploaded. Select the image" })).toBeVisible();
  assert.equal((await state()).versions.length, 1, "upload does not save or publish the page");
  await page
    .getByLabel("Page title", { exact: true })
    .fill("First manual save");
  await save();
  await expect(status).toHaveText("Saving…");
  await page
    .getByLabel("Page title", { exact: true })
    .fill("Edit during request");
  await expect(status).toHaveText("Unsaved changes");
  await save();
  await expect(status).toHaveText("Saved to CMS");
  const heading = initial.tree.find((node) => node.type === "text.heading");
  await page
    .locator(`[data-puck-layer-tree-id="${heading.id}"]`)
    .getByText("Heading", { exact: true })
    .click();
  await page
    .getByLabel("text", { exact: true })
    .fill("Canonical browser heading");
  await page
    .getByRole("button", { name: "Duplicate selected", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Redo", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await save();
  await expect(status).toHaveText("Saved to CMS");
  const saved = (await state()).versions.at(-1);
  const allIds = [];
  function collect(nodes) {
    for (const n of nodes) {
      allIds.push(n.id);
      Object.values(n.slots).forEach(collect);
    }
  }
  collect(saved.tree);
  assert.equal(allIds.length, new Set(allIds).size);
  assert(allIds.every((id) => /^[a-f\d-]{36}$/i.test(id)));
  assert(saved.tree.some((node) => node.id === heading.id));
  assert.deepEqual(saved.seo, initial.seo);
  for (const original of initial.tree.filter((node) => node.id !== heading.id))
    assert.deepEqual(
      saved.tree.find((node) => node.id === original.id),
      original,
      "untouched widgets retain properties/styles/media IDs",
    );
  await page
    .locator(`[data-puck-layer-tree-id="${image.id}"]`)
    .getByText("Image", { exact: true })
    .click();
  const picker = page.getByRole("combobox", { name: /src.*persistent image/ });
  const selectedAsset = await picker.inputValue();
  await picker.selectOption("");
  const beforeInvalid = (await state()).versions.length;
  await save();
  await expect(page.locator(".visual-error")).toContainText(
    "persistent CMS asset",
  );
  assert.equal((await state()).versions.length, beforeInvalid);
  await expect(page.locator('.visual-error')).toHaveCSS('pointer-events', 'none');
  await picker.selectOption(selectedAsset);
  await save();
  await expect(status).toHaveText("Saved to CMS");
  await page
    .getByLabel("Element to add", { exact: true })
    .selectOption("Section");
  await page.getByRole("button", { name: "Add to page", exact: true }).click();
  const sectionId = (await page.locator(".lab-selection-info").innerText())
    .split(" · ")
    .at(-1);
  const source = page.getByTestId("drawer-item:Divider");
  const target = frame.locator(`[data-puck-dropzone="${sectionId}:content"]`);
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const a = await source.boundingBox(),
    b = await target.boundingBox();
  assert(a && b);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, {
    steps: 5,
  });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 30 });
  await page.waitForTimeout(500);
  await page.mouse.move(b.x + b.width / 2 + 8, b.y + b.height / 2 + 8, {
    steps: 3,
  });
  await page.mouse.up();
  await save();
  await expect(status).toHaveText("Saved to CMS");
  const dragged = (await state()).versions
    .at(-1)
    .tree.find((node) => node.id === sectionId);
  assert.equal(dragged.slots.content[0].type, "basic.divider");
  for (const [width, device] of [
    [390, "Mobile"],
    [768, "Tablet"],
    [1280, "Desktop"],
  ]) {
    await page.getByRole("button", { name: device, exact: true }).click();
    await expect
      .poll(() => frame.locator("body").evaluate(() => innerWidth))
      .toBe(width);
  }
  await page
    .getByRole("button", { name: "Reload server draft", exact: true })
    .click();
  await expect(page.getByLabel("Page title", { exact: true })).toHaveValue(
    "Edit during request",
  );
  await context.request.get(`${apiOrigin}/visual-fixture/control?status=409`);
  await page
    .getByLabel("Page title", { exact: true })
    .fill("Retain conflict edits");
  await save();
  await expect(page.getByLabel("Save status", { exact: true })).toHaveText(
    "Reload required",
  );
  await expect(page.getByLabel("Page title", { exact: true })).toHaveValue(
    "Retain conflict edits",
  );
  await expect(
    page.getByRole("button", { name: "Save draft", exact: true }),
  ).toBeDisabled();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Reload server draft", exact: true })
    .click();
  await expect(page.getByLabel("Page title", { exact: true })).toHaveValue(
    "Edit during request",
  );
  await page
    .getByRole("button", { name: "Version history", exact: true })
    .click();
  await page
    .getByRole("button", { name: "View version 1", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Version 1 preview" }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Restore version 1", exact: true })
    .click();
  await expect(page.getByLabel("Page title", { exact: true })).toHaveValue(
    "Production fixture",
  );
  await page
    .getByRole("button", { name: "Close history", exact: true })
    .click();
  const restored = await state();
  await expect(page.getByLabel("Save status", { exact: true })).toHaveText(
    "Saved to CMS",
  );
  await expect(frame.locator(`[data-lab-id="${heading.id}"]`)).toHaveText(
    heading.props.text,
  );
  assert.equal(restored.publication, "unchanged");
  assert.deepEqual(restored.versions.at(-1), initial);
  await page.getByRole("button", { name: "Preview saved version", exact: true }).click();
  const savedPreview = page.frameLocator('iframe[title="Authenticated saved version"]');
  await expect(savedPreview.locator(".lab-document")).toContainText("Your storefront.");
  await page.getByRole("button", { name: "Close saved preview", exact: true }).click();
  assert.deepEqual(labCalls, []);
  assert.equal(await page.evaluate(() => window.__labStorageAccess), 0);
  await page.screenshot({ path: ".next-builder-lab/visual-editor.png" });
  await page.goto(`${origin}/cms/visual/pages/legacy-test`);
  await expect(page.locator(".visual-start [role=alert]")).toContainText(
    "conflict",
  );
  await expect(page.locator(".visual-editor")).toHaveCount(0);
  console.log(
    "PASS: production editor auth/load, 35 widgets, manual CAS save/in-flight edits, duplicate/undo/redo UUIDs, iframe widths, conflict retention/reload, exact history/restore, legacy rejection and Lab endpoint isolation.",
  );
}
