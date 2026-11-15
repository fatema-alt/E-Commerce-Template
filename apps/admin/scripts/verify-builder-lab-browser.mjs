import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { expect } from "@playwright/test";
import { load } from "./builder-lab-fixtures.mjs";
import { verifyThemeBuilder } from "./verify-builder-lab-theme-browser.mjs";
import { verifyDesignSystem } from "./verify-builder-lab-design-browser.mjs";
import { verifyLibrary } from "./verify-builder-lab-library-browser.mjs";
import { visualFixture, verifyVisualEditor } from "./verify-visual-editor-browser.mjs";
import { siteFixture, verifySiteManager } from './verify-site-manager-browser.mjs';
import { verifyVisualMedia } from './verify-visual-media-browser.mjs';
import { verifyVisualCommerce } from './verify-visual-commerce-browser.mjs';

const require = createRequire(import.meta.url);
const visualOnly = process.argv.includes("--visual-only");
const siteOnly = process.argv.includes('--site-only');
const mediaOnly = process.argv.includes('--media-only');
const commerceOnly = process.argv.includes('--commerce-only');
const handleVisual = visualOnly || mediaOnly || commerceOnly ? visualFixture(commerceOnly) : siteOnly ? siteFixture() : () => false;
const themeOnly = process.argv.includes("--theme-only");
const designOnly = process.argv.includes("--design-only");
const libraryOnly = process.argv.includes("--library-only");
const labPath = mediaOnly ? '/cms/visual/media' : siteOnly ? '/cms/visual/site' : visualOnly || commerceOnly ? "/cms/visual/pages/production-test" : designOnly
  ? "/cms/builder-lab/design"
  : themeOnly
    ? "/cms/builder-lab/theme"
    : "/cms/builder-lab";
const initialSurface = siteOnly || mediaOnly ? '.site-manager' : visualOnly || commerceOnly ? ".visual-editor" : designOnly
  ? ".design-workspace"
  : themeOnly
    ? ".theme-lab"
    : ".builder-lab";
const heap = process.env.BUILDER_LAB_HEAP_MB || "896";
const app = fileURLToPath(new URL("../", import.meta.url));
const api = createServer((req, res) => {
  res.setHeader(
    "Access-Control-Allow-Origin",
    req.headers.origin || "http://127.0.0.1",
  );
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type,X-Commerce-Admin",
  );
  if (req.method === "OPTIONS") {
    res.end();
    return;
  }
  res.setHeader("Content-Type", "application/json");
  if (handleVisual(req, res)) return;
  if (req.url === "/api/v1/auth/me") {
    const role = siteOnly && req.headers.cookie?.includes('commerce_admin_session=super') ? 'SUPER_ADMIN' : req.headers.cookie?.includes("commerce_admin_session=admin")
      ? "ADMIN"
      : req.headers.cookie?.includes("commerce_admin_session=staff")
        ? "STAFF"
        : null;
    // A failed session check must not mount the editor. Use 403 here to avoid
    // compiling the unrelated login page in this memory-bounded lab harness.
    res.statusCode = role ? 200 : 403;
    res.end(
      JSON.stringify(
        role
          ? {
              user: {
                id: req.headers.cookie?.includes(
                  "commerce_admin_session=admin-other",
                )
                  ? "lab-other"
                  : "lab-fixture",
                email: "lab@example.test",
                role,
              },
            }
          : {},
      ),
    );
    return;
  }
  res.end(JSON.stringify({ items: [], total: 0 }));
});
await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
const free = createServer();
await new Promise((resolve) => free.listen(0, "127.0.0.1", resolve));
const port = free.address().port;
await new Promise((resolve) => free.close(resolve));
const origin = `http://127.0.0.1:${port}`;
let output = "";
const next = spawn(
  process.execPath,
  [
    `--max-old-space-size=${heap}`,
    "--max-semi-space-size=2",
    require.resolve("next/dist/bin/next"),
    "dev",
    "--webpack",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    cwd: app,
    windowsHide: true,
    env: {
      ...process.env,
      NODE_OPTIONS: `--max-old-space-size=${heap} --max-semi-space-size=2`,
      NEXT_DIST_DIR: ".next-builder-lab",
      NEXT_PUBLIC_API_URL: `http://127.0.0.1:${api.address().port}/api/v1`,
      BUILDER_LAB_REACT_COMPILER: "true",
      BUILDER_LAB_BROWSER_TEST: "true",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
for (const stream of [next.stdout, next.stderr])
  stream.on("data", (bytes) => {
    output = (output + bytes).slice(-18000);
    if (process.env.BUILDER_LAB_VERBOSE === "true") process.stdout.write(bytes);
  });
let browser;
const errors = [];
next.on("exit", () => {
  if (browser) void browser.close().catch(() => {});
});
try {
  for (let i = 0; i < 120; i++) {
    try {
      const response = await fetch(`${origin}${labPath}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (response.ok) break;
    } catch {}
    if (next.exitCode !== null) throw new Error(output);
    await delay(500);
  }
  browser = await chromium.launch({
    executablePath:
      process.env.BUILDER_LAB_BROWSER ||
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
    args: [
      "--disable-gpu",
      "--renderer-process-limit=1",
      ...(process.env.BUILDER_LAB_RENDERER_HEAP_MB
        ? [
            `--js-flags=--max-old-space-size=${process.env.BUILDER_LAB_RENDERER_HEAP_MB}`,
          ]
        : []),
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });
  if (visualOnly || siteOnly || mediaOnly || commerceOnly) await context.addInitScript(() => {
    window.__labStorageAccess = 0;
    for (const method of ["getItem", "setItem", "removeItem"]) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        if (String(args[0]).startsWith("ds-mart:builder-lab")) window.__labStorageAccess++;
        return original.apply(this, args);
      };
    }
  });
  const page = await context.newPage();
  // Provider/media availability is external to this isolated editor test. Test
  // canonical URLs and actual player DOM without contacting third parties.
  await context.route("https://**", (route) => route.abort());
  page.setDefaultTimeout(45000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/reload|refresh/i.test(message.text()))
      console.log("[dev browser]", message.text());
  });
  await page.goto(`${origin}${labPath}`, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page.waitForTimeout(2000);
  assert.equal(
    await page.locator(initialSurface).count(),
    0,
    "guest cannot access editor",
  );
  console.log("PASS: unauthenticated editor gate");
  await context.addCookies([
    {
      name: "commerce_admin_session",
      value: "staff",
      domain: "127.0.0.1",
      path: "/api/v1",
    },
  ]);
  await page.goto(`${origin}${labPath}`, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page
    .getByRole("alert")
    .filter({ hasText: siteOnly || mediaOnly ? 'requires ADMIN' : "requires an Admin" })
    .waitFor();
  console.log("PASS: staff editor gate");
  await context.addCookies([
    {
      name: "commerce_admin_session",
      value: "admin",
      domain: "127.0.0.1",
      path: "/api/v1",
    },
  ]);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator(initialSurface).waitFor();
  if (commerceOnly) {
    await verifyVisualCommerce(page, context, origin, `http://127.0.0.1:${api.address().port}/api/v1`);
    assert.deepEqual(errors, []);
  } else if (mediaOnly) {
    await verifyVisualMedia(page, context, origin, `http://127.0.0.1:${api.address().port}/api/v1`);
    assert.deepEqual(errors, []);
  } else if (siteOnly) {
    await verifySiteManager(page, context, origin, `http://127.0.0.1:${api.address().port}/api/v1`);
    assert.deepEqual(errors, []);
  } else if (visualOnly) {
    await verifyVisualEditor(page, context, origin, `http://127.0.0.1:${api.address().port}/api/v1`);
    assert.deepEqual(errors, []);
  } else if (libraryOnly) {
    await verifyLibrary(page, context, origin);
    assert.deepEqual(errors, []);
  } else if (designOnly) {
    await verifyDesignSystem(page, context, origin);
    assert.deepEqual(errors, []);
  } else if (themeOnly) {
    await verifyThemeBuilder(page, context, origin);
    assert.deepEqual(errors, []);
  } else {
    // Exercise the native RSC/client-module graph before mutating editor state.
    // Next dev compiles this graph lazily; warming it also makes hydration failures
    // fail early, instead of after the long per-widget editing matrix.
    const { labConfig } = load("config");
    const { extendedComponents } = load("elements");
    const preflightData = {
      root: { props: {} },
      content: Object.keys(extendedComponents).map((type) => ({
        type,
        props: {
          ...structuredClone(labConfig.components[type].defaultProps),
          id: `preflight-${type}`,
        },
      })),
    };
    const preflightResponse = await context.request.post(
      `${origin}/api/v1/builder-lab/render`,
      {
        headers: { Origin: origin, "X-Commerce-Admin": "1" },
        data: {
          format: "ds-mart-builder-lab",
          version: 1,
          data: preflightData,
        },
      },
    );
    assert.equal(
      preflightResponse.status(),
      200,
      await preflightResponse.text(),
    );
    const preflightPage = await context.newPage();
    preflightPage.on("console", (message) =>
      console.log("[RSC browser]", message.type(), message.text()),
    );
    preflightPage.on("framenavigated", (frame) => {
      if (frame === preflightPage.mainFrame())
        console.log("[RSC navigation]", frame.url());
    });
    preflightPage.on("pageerror", (error) => errors.push(error.message));
    await preflightPage.goto(origin + (await preflightResponse.json()).path, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    for (const type of Object.keys(extendedComponents))
      await preflightPage
        .locator(`[data-lab-id="preflight-${type}"]`)
        .waitFor({ timeout: 45000 });
    const preflightTab = preflightPage
      .locator('[data-lab-id="preflight-Tabs"]')
      .getByRole("tab", { name: "Details", exact: true });
    await preflightTab.click();
    await expect(preflightTab).toHaveAttribute("aria-selected", "true");
    await preflightPage.close();
    await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
    await page.locator(".builder-lab").waitFor();
    console.log(
      "PASS: all 25 new widgets native Next RSC preflight and Tabs hydration",
    );
    const frame = page.frameLocator(".lab-viewport iframe");
    await frame.locator('[data-lab-id="heading-demo"]').waitFor();
    assert.equal(
      await page
        .getByLabel("Search elements", { exact: true })
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)",
    );
    assert(
      await frame
        .locator(".lab-document")
        .evaluate((el) => el.getBoundingClientRect().height >= innerHeight),
      "document background covers the real iframe viewport",
    );
    await page.screenshot({
      path: fileURLToPath(
        new URL("../.next-builder-lab/lab-interface.png", import.meta.url),
      ),
    });
    await page.getByLabel("Search elements", { exact: true }).fill("divider");
    assert.equal(await page.getByTestId("drawer-item:Divider").count(), 1);
    assert.equal(await page.getByTestId("drawer-item:Heading").count(), 0);
    await page
      .getByLabel("Search elements", { exact: true })
      .fill("no-such-widget");
    await page.getByText(/No widgets match/).waitFor();
    await page.getByLabel("Search elements", { exact: true }).fill("");
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page
      .getByRole("heading", { name: "Template library", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Navigator", exact: true }).click();
    assert(await page.locator(".lab-navigator").isVisible());
    const sectionRow = page.locator('[data-puck-layer-tree-id="section-demo"]');
    await sectionRow
      .getByRole("button", { name: "Collapse", exact: true })
      .first()
      .click();
    assert.equal(
      await page
        .locator('[data-puck-layer-tree-id="container-demo"]')
        .isVisible(),
      false,
    );
    await sectionRow
      .getByRole("button", { name: "Expand", exact: true })
      .first()
      .click();
    assert.equal(
      await page
        .locator('[data-puck-layer-tree-id="container-demo"]')
        .isVisible(),
      true,
    );
    await page.getByRole("button", { name: "Elements", exact: true }).click();
    await page.getByLabel("Search elements", { exact: true }).focus();
    await page.keyboard.press("Tab");
    assert.equal(
      await page
        .locator("summary")
        .first()
        .evaluate((el) => el === document.activeElement),
      true,
      "categories participate in keyboard navigation",
    );
    await page.keyboard.press("Enter");
    assert.equal(
      await page.locator("details").first().getAttribute("open"),
      null,
    );
    await page.keyboard.press("Enter");
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "saved locally" })
      .waitFor();
    assert.equal(
      await page.getByLabel("Save status", { exact: true }).innerText(),
      "Saved locally",
    );
    const saved = () =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("ds-mart:builder-lab:v1:lab-fixture"))
            .data,
      );
    const initial = await saved();
    assert.equal(
      initial.content[0].props.content[0].props.content[0].type,
      "Columns",
    );
    const columns = frame.locator('[data-lab-id="columns-demo"]');
    assert.equal(
      (
        await columns.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
      ).split(" ").length,
      2,
    );
    await page.getByRole("button", { name: "Mobile", exact: true }).click();
    await page.waitForTimeout(400);
    assert.equal(await frame.locator("body").evaluate(() => innerWidth), 390);
    assert.equal(
      (
        await columns.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
      ).split(" ").length,
      1,
    );
    await page.getByRole("button", { name: "Tablet", exact: true }).click();
    await page.waitForTimeout(200);
    assert.equal(await frame.locator("body").evaluate(() => innerWidth), 768);
    await page.getByRole("button", { name: "Desktop", exact: true }).click();
    // Native Puck outline selection: use the last matching label, after the palette.
    await page
      .locator(".lab-navigator")
      .getByText("Heading", { exact: true })
      .last()
      .click();
    await page
      .getByRole("heading", { name: "Heading settings", exact: true })
      .waitFor();
    await page
      .getByLabel("text", { exact: true })
      .fill("Browser edited heading");
    assert.equal(
      await page
        .getByLabel("text", { exact: true })
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)",
      "Admin dark mode does not leak into the light inspector",
    );
    await page.getByText("Style", { exact: true }).click();
    await page
      .getByLabel("Text / border color (hex)", { exact: true })
      .fill("#ff0000");
    await page.getByLabel("Border width", { exact: true }).fill("2");
    await page.getByLabel("Shadow", { exact: true }).selectOption("soft");
    assert.equal(
      await frame
        .locator('[data-lab-id="heading-demo"]')
        .evaluate((el) => getComputedStyle(el).borderTopWidth),
      "2px",
    );
    assert.notEqual(
      await frame
        .locator('[data-lab-id="heading-demo"]')
        .evaluate((el) => getComputedStyle(el).boxShadow),
      "none",
    );
    await page.getByText("Advanced", { exact: true }).click();
    await page
      .getByLabel("Responsive visibility", { exact: true })
      .selectOption("mobile");
    assert.equal(
      await frame
        .locator('[data-lab-id="heading-demo"]')
        .evaluate((el) => getComputedStyle(el).display),
      "none",
    );
    await page.getByRole("button", { name: "Mobile", exact: true }).click();
    await page.waitForTimeout(300);
    assert.notEqual(
      await frame
        .locator('[data-lab-id="heading-demo"]')
        .evaluate((el) => getComputedStyle(el).display),
      "none",
    );
    await page
      .getByLabel("Responsive visibility", { exact: true })
      .selectOption("all");
    await page.getByRole("button", { name: "Desktop", exact: true }).click();
    await page.getByLabel("Search elements", { exact: true }).focus();
    await page.keyboard.press("Control+s");
    assert.equal(
      await page.getByLabel("Save status", { exact: true }).innerText(),
      "Saved locally",
    );
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    assert(
      (await saved()).content[0].props.content[0].props.content[0].props.left[0]
        .props.text === "Browser edited heading",
    );
    assert(
      (
        await columns
          .locator('[data-lab-id="heading-demo"]')
          .getAttribute("style")
      ).includes("rgb(255, 0, 0)"),
    );
    await page
      .getByRole("button", { name: "Duplicate selected", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    let data = await saved();
    assert.equal(
      data.content[0].props.content[0].props.content[0].props.left.length,
      4,
    );
    const duplicatedId =
      data.content[0].props.content[0].props.content[0].props.left[1].props.id;
    assert.notEqual(duplicatedId, "heading-demo");
    await page.getByRole("button", { name: "Move up", exact: true }).click();
    await page
      .getByRole("button", { name: "Delete selected", exact: true })
      .click();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    assert.deepEqual(await saved(), data);
    const renderResponse = page.waitForResponse(
      (response) => response.url().endsWith("/api/v1/builder-lab/render"),
      { timeout: 45000 },
    );
    await page
      .getByRole("button", { name: "Render on server", exact: true })
      .click();
    const response = await renderResponse;
    assert.equal(response.status(), 200, await response.text());
    const serverFrame = page.frameLocator(
      'iframe[title="Server rendered document"]',
    );
    await serverFrame
      .getByText("Browser edited heading", { exact: true })
      .first()
      .waitFor({ timeout: 45000 });
    assert.equal(
      await serverFrame.locator('[data-lab-id="columns-demo"]').count(),
      1,
    );
    await page
      .getByRole("button", { name: "Close server preview", exact: true })
      .click();
    console.log("PASS: native Next server rendering of the saved document");
    // Build a second nested section through the visible element/slot controls.
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    const add = async (type) => {
      await page
        .getByLabel("Element to add", { exact: true })
        .selectOption(type);
      await page
        .getByRole("button", { name: /^(Add inside selected|Add to page)$/ })
        .click();
      await page
        .getByRole("heading", { name: `${type} settings`, exact: true })
        .waitFor();
    };
    await add("Section");
    await add("Container");
    await add("Columns");
    await add("Heading");
    const selectColumns = () =>
      page
        .locator(".lab-navigator")
        .getByText("Columns", { exact: true })
        .first()
        .click();
    await selectColumns();
    await add("Paragraph");
    await selectColumns();
    await page
      .getByLabel("Destination slot", { exact: true })
      .selectOption("right");
    await add("Image");
    await selectColumns();
    await page
      .getByLabel("Destination slot", { exact: true })
      .selectOption("left");
    await add("Button");
    await page
      .locator(".lab-navigator")
      .getByText("Section", { exact: true })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Duplicate selected", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    data = await saved();
    assert.equal(data.content.length, 3);
    const ids = [];
    const visit = (nodes) => {
      for (const node of nodes) {
        ids.push(node.props.id);
        for (const value of Object.values(node.props))
          if (Array.isArray(value)) visit(value);
      }
    };
    visit(data.content);
    assert.equal(
      new Set(ids).size,
      ids.length,
      "duplicating a section regenerates all descendant IDs",
    );
    console.log(
      "PASS: add Section → Container → Columns → widgets and duplicate a nested section",
    );
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    await add("Section");
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    const emptySectionId = (await saved()).content[0].props.id;
    const source = page.getByTestId("drawer-item:Divider");
    const target = frame.locator(
      `[data-puck-dropzone="${emptySectionId}:content"]`,
    );
    await source.scrollIntoViewIfNeeded();
    await target.scrollIntoViewIfNeeded();
    const sourceBox = await source.boundingBox();
    const targetBox = await target.boundingBox();
    assert(sourceBox && targetBox);
    await page.screenshot({
      path: fileURLToPath(
        new URL("../.next-builder-lab/lab-before-drag.png", import.meta.url),
      ),
    });
    await page.mouse.move(
      sourceBox.x + sourceBox.width / 2,
      sourceBox.y + sourceBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      sourceBox.x + sourceBox.width / 2 + 12,
      sourceBox.y + sourceBox.height / 2,
      { steps: 5 },
    );
    await page.mouse.move(
      targetBox.x + targetBox.width / 2,
      targetBox.y + targetBox.height / 2,
      { steps: 30 },
    );
    await page.waitForTimeout(500);
    await page.mouse.move(
      targetBox.x + targetBox.width / 2 + 8,
      targetBox.y + targetBox.height / 2 + 8,
      { steps: 5 },
    );
    await page.mouse.up();
    await page.waitForTimeout(500);
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    const dropped = await saved();
    assert.equal(
      dropped.content[0].props.content[0]?.type,
      "Divider",
      `pointer drag from palette inserts into the iframe slot: ${await target.innerHTML()}`,
    );
    console.log(
      "PASS: pointer drag from element palette into nested iframe slot",
    );
    await page
      .locator(".lab-navigator")
      .getByText("Section", { exact: true })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Add section above", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    assert.equal((await saved()).content.length, dropped.content.length + 1);
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    assert.equal(
      await page
        .getByRole("button", { name: "Preview", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.deepEqual(errors, []);
    await page.screenshot({
      path: fileURLToPath(
        new URL("../.next-builder-lab/lab-preview.png", import.meta.url),
      ),
    });
    console.log(
      "PASS: guest/role gate, React Compiler, nested slots, navigator selection, text/color editing, duplicate/reorder/delete/undo/redo, local restore, actual iframe breakpoints/mobile stacking and authenticated server rendering.",
    );
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    await page.getByLabel("Search elements", { exact: true }).fill("markdown");
    const richTile = page
      .getByTestId("drawer-item:RichText")
      .locator(".lab-widget");
    assert.equal(
      await page.locator('.lab-widget[tabindex="0"]').count(),
      1,
      "background drag copies are excluded from keyboard navigation",
    );
    await richTile.focus();
    await richTile.press("Enter");
    await page
      .getByRole("heading", { name: "RichText settings", exact: true })
      .waitFor();
    await page.getByLabel("Search elements", { exact: true }).fill("");
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    await add("Section");
    await add("AdvancedContainer");
    const saveNow = async () => {
      await page
        .getByRole("button", { name: "Save test document", exact: true })
        .click();
      return saved();
    };
    const matrixBase = await saveNow();
    const parentId = matrixBase.content[0].props.content[0].props.id;
    const findNode = (doc, id) => {
      const visit = (nodes) => {
        for (const node of nodes) {
          if (node.props.id === id) return node;
          for (const value of Object.values(node.props))
            if (Array.isArray(value) && value[0]?.type) {
              const found = visit(value);
              if (found) return found;
            }
        }
      };
      return visit(doc.content);
    };
    const widgetNames = [
      "RichText",
      "HighlightText",
      "Blockquote",
      "IconList",
      "NumberedList",
      "Video",
      "YouTubeEmbed",
      "VimeoEmbed",
      "ImageGallery",
      "ImageCaption",
      "Accordion",
      "Tabs",
      "IconBox",
      "Counter",
      "Badge",
      "FeatureCard",
      "Testimonial",
      "TestimonialGrid",
      "CallToAction",
      "PricingCard",
      "FAQSection",
      "TrustBadgeGroup",
      "AdvancedContainer",
      "ResponsiveGrid",
      "FlexLayout",
    ];
    const labels = {
      YouTubeEmbed: "YouTube Embed",
      FAQSection: "FAQ Section",
      ImageCaption: "Image with Caption",
      CallToAction: "Call to Action",
    };
    const labelFor = (type) =>
      labels[type] ?? type.replace(/([a-z])([A-Z])/g, "$1 $2");
    const selectNode = async (id, type) => {
      await page
        .locator(`[data-puck-layer-tree-id="${id}"]`)
        .getByText(labelFor(type), { exact: true })
        .first()
        .click();
      await page
        .getByRole("heading", { name: `${type} settings`, exact: true })
        .waitFor();
    };
    const contentFields = {
      RichText: "Text (**bold**, *italic*, `code`)",
      HighlightText: "highlight",
      Blockquote: "text",
      Video: "Poster image URL (optional)",
      YouTubeEmbed: "title",
      VimeoEmbed: "title",
      ImageCaption: "caption",
      IconBox: "title",
      Counter: "label",
      Badge: "text",
      FeatureCard: "title",
      Testimonial: "name",
      CallToAction: "title",
      PricingCard: "title",
      FAQSection: "title",
    };
    const collectionFields = {
      IconList: "text",
      NumberedList: "text",
      ImageGallery: "caption",
      Accordion: "Answer",
      Tabs: "Tab content",
      TestimonialGrid: "name",
      PricingCard: "text",
      FAQSection: "Answer",
      TrustBadgeGroup: "text",
    };
    const widgetIds = {};
    for (const type of widgetNames) {
      await selectNode(parentId, "AdvancedContainer");
      await add(type);
      let doc = await saveNow();
      const node = findNode(doc, parentId).props.content[0];
      widgetIds[type] = node.props.id;
      await page.getByText("Content", { exact: true }).click();
      if (contentFields[type])
        await page
          .locator(".lab-inspector")
          .getByLabel(contentFields[type])
          .fill(type === "Video" ? "/globe.svg" : `Edited ${type}`);
      if (collectionFields[type]) {
        await page
          .locator('.lab-inspector [class*="ArrayFieldItem-summary"]')
          .first()
          .click();
        await page
          .locator(".lab-inspector")
          .getByLabel(collectionFields[type])
          .last()
          .fill(`Edited ${type} item`);
      }
      if (type === "Video") {
        await page
          .getByLabel("Autoplay", { exact: true })
          .selectOption("muted");
        await page
          .getByLabel("Show controls", { exact: true })
          .selectOption("no");
        assert.equal(
          await frame
            .locator(`[data-lab-id="${node.props.id}"] video`)
            .evaluate((el) => el.muted && el.autoplay && !el.controls),
          true,
        );
      }
      if (type === "YouTubeEmbed") {
        await page
          .getByLabel("YouTube URL", { exact: true })
          .fill("javascript:alert(1)");
        await page
          .getByRole("button", { name: "Save test document", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "Unsupported embed URL" })
          .waitFor();
        await page
          .getByLabel("YouTube URL", { exact: true })
          .fill("https://youtu.be/aqz-KE-bpKQ");
      }
      await page.getByText("Style", { exact: true }).click();
      await page
        .getByLabel("Background (hex)", { exact: true })
        .fill("#f8fafc");
      await page.getByText("Advanced", { exact: true }).click();
      await page.getByLabel("padding", { exact: true }).fill("20");
      const output = frame.locator(`[data-lab-id="${node.props.id}"]`);
      assert.deepEqual(
        await output.evaluate((el) => [
          getComputedStyle(el).backgroundColor,
          getComputedStyle(el).paddingTop,
        ]),
        ["rgb(248, 250, 252)", "20px"],
        `${type}: inspector affects canvas`,
      );
      if (
        ["AdvancedContainer", "ResponsiveGrid", "FlexLayout"].includes(type)
      ) {
        await add("Heading");
        await selectNode(node.props.id, type);
      }
      doc = await saveNow();
      const count = findNode(doc, parentId).props.content.length;
      await page
        .getByRole("button", { name: "Duplicate selected", exact: true })
        .click();
      const duplicated = await saveNow();
      assert.equal(
        findNode(duplicated, parentId).props.content.length,
        count + 1,
        `${type}: duplicate`,
      );
      const collectIds = (nodes) =>
        nodes.flatMap((item) => [
          item.props.id,
          ...Object.values(item.props)
            .filter((value) => Array.isArray(value) && value[0]?.type)
            .flatMap(collectIds),
        ]);
      const duplicateIds = collectIds(duplicated.content);
      assert.equal(
        new Set(duplicateIds).size,
        duplicateIds.length,
        `${type}: descendant IDs`,
      );
      await page
        .getByRole("button", { name: "Delete selected", exact: true })
        .click();
      const remaining = await saveNow();
      assert.equal(
        findNode(remaining, parentId).props.content.length,
        count,
        `${type}: delete`,
      );
      assert(findNode(remaining, node.props.id), `${type}: original preserved`);
      await page
        .getByRole("button", { name: "Restore test document", exact: true })
        .click();
      assert.deepEqual(await saveNow(), remaining, `${type}: save/restore`);
      console.log(`PASS: ${type} add/edit/nest/duplicate/delete/save/restore`);
    }
    const responsiveGrid = frame.locator(
      `[data-lab-id="${widgetIds.ResponsiveGrid}"] .lab-breakpoint-grid`,
    );
    assert.equal(
      (
        await responsiveGrid.evaluate(
          (el) => getComputedStyle(el).gridTemplateColumns,
        )
      ).split(" ").length,
      3,
    );
    await page.getByRole("button", { name: "Tablet", exact: true }).click();
    await page.waitForTimeout(300);
    assert.equal(
      (
        await responsiveGrid.evaluate(
          (el) => getComputedStyle(el).gridTemplateColumns,
        )
      ).split(" ").length,
      2,
    );
    await page.getByRole("button", { name: "Mobile", exact: true }).click();
    await page.waitForTimeout(300);
    for (const [type, id] of Object.entries(widgetIds)) {
      const element = frame.locator(`[data-lab-id="${id}"]`);
      assert(await element.isVisible(), `${type}: mobile rendering`);
      assert(
        await element.evaluate(
          (el) => el.getBoundingClientRect().width <= innerWidth,
        ),
        `${type}: mobile width`,
      );
    }
    for (const type of ["ImageGallery", "TestimonialGrid", "ResponsiveGrid"]) {
      const grid = frame
        .locator(`[data-lab-id="${widgetIds[type]}"]`)
        .locator(
          type === "ResponsiveGrid"
            ? ".lab-breakpoint-grid"
            : ".lab-responsive-cards",
        );
      assert.equal(
        (
          await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
        ).split(" ").length,
        1,
        `${type}: mobile columns`,
      );
    }
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const tabs = frame.locator(`[data-lab-id="${widgetIds.Tabs}"]`);
    await tabs.getByRole("tab", { name: "Details", exact: true }).click();
    await expect(
      tabs.getByRole("tab", { name: "Details", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await tabs
      .getByRole("tab", { name: "Details", exact: true })
      .press("ArrowLeft");
    await expect(
      tabs.getByRole("tab", { name: "Overview", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    assert(
      await tabs
        .getByRole("tab", { name: "Overview", exact: true })
        .evaluate((el) => el.ownerDocument.activeElement === el),
      "arrow navigation moves focus inside the real Puck iframe",
    );
    const disclosure = frame
      .locator(`[data-lab-id="${widgetIds.Accordion}"] details`)
      .first();
    await disclosure.locator("summary").click();
    assert.equal(await disclosure.getAttribute("open"), null);
    await disclosure.locator("summary").focus();
    await disclosure.locator("summary").press("Enter");
    assert.notEqual(await disclosure.getAttribute("open"), null);
    await saveNow();
    await page
      .getByRole("button", { name: "Render on server", exact: true })
      .click();
    const expandedServer = page.frameLocator(
      'iframe[title="Server rendered document"]',
    );
    for (const [type, id] of Object.entries(widgetIds)) {
      await expandedServer
        .locator(`[data-lab-id="${id}"]`)
        .waitFor({ timeout: 45000 });
      assert.equal(
        await expandedServer.locator(`[data-lab-id="${id}"]`).count(),
        1,
        `${type}: native server rendering`,
      );
    }
    await expandedServer
      .locator(`[data-lab-id="${widgetIds.Tabs}"]`)
      .getByRole("tab", { name: "Details", exact: true })
      .click();
    await expect(
      expandedServer
        .locator(`[data-lab-id="${widgetIds.Tabs}"]`)
        .getByRole("tab", { name: "Details", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await page
      .getByRole("button", { name: "Close server preview", exact: true })
      .click();
    assert.deepEqual(errors, []);
    console.log(
      "PASS: all 25 new widgets, structured collection edits, keyboard insertion, mobile layouts, interactive tabs/disclosures, URL rejection and native Next server rendering.",
    );
    await verifyThemeBuilder(page, context, origin);
    const designPage = await context.newPage();
    designPage.setDefaultTimeout(45000);
    designPage.on("pageerror", (error) => errors.push(error.message));
    await page.close();
    await designPage.goto(`${origin}/cms/builder-lab/design`, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    await verifyDesignSystem(designPage, context, origin);
    assert.deepEqual(errors, []);
    await designPage.goto(`${origin}/cms/builder-lab`, {
      waitUntil: "domcontentloaded",
    });
    await verifyLibrary(designPage, context, origin);
    assert.deepEqual(errors, []);
  }
} catch (error) {
  console.error(error);
  console.error("Browser JavaScript errors:", errors);
  for (const context of browser?.contexts() || [])
    for (const page of context.pages())
      console.error(
        await page
          .locator(".lab-inspector")
          .innerHTML({ timeout: 1000 })
          .catch(() => ""),
      );
  console.error(output);
  if (browser) {
    for (const context of browser.contexts())
      for (const page of context.pages()) {
        try {
          console.error(
            (await page.locator("body").innerText({ timeout: 1000 })).slice(
              -10000,
            ),
          );
        } catch {}
      }
  }
  throw error;
} finally {
  await browser?.close();
  next.kill();
  await new Promise((resolve) => api.close(resolve));
}
