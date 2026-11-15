import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { load } from "./builder-lab-fixtures.mjs";
export async function verifyThemeBuilder(
  page,
  context,
  origin,
  { nativeNext = true } = {},
) {
  const pageKey = "ds-mart:builder-lab:v1:lab-fixture",
    themeKey = "ds-mart:builder-lab:theme:v1:lab-fixture";
  const originalPage = await page.evaluate(
    (key) => localStorage.getItem(key),
    pageKey,
  );
  const warm = await context.request.post(
    `${origin}/api/v1/builder-lab/theme-render`,
    { headers: { Origin: origin, "X-Commerce-Admin": "1" }, data: {} },
  );
  assert.equal(warm.status(), 400);
  if (nativeNext) {
    // Compile the native RSC/client graph before editing local drafts. Next dev
    // can refresh open editors when this graph is first compiled (Step 4 too).
    const theme = load("theme-document");
    const { themeConfig } = load("theme-config");
    let sequence = 0;
    const template = theme.createTemplate(
      "custom",
      "Theme preflight",
      () => `warm-${++sequence}`,
    );
    template.conditions = [{ scope: "custom", target: "" }];
    for (const type of ["Tabs", "Video", "YouTubeEmbed", "VimeoEmbed"])
      template.document.content[0].props.content.push({
        type,
        props: {
          ...structuredClone(themeConfig.components[type].defaultProps),
          id: `warm-${type}`,
        },
      });
    const response = await context.request.post(
      `${origin}/api/v1/builder-lab/theme-render`,
      {
        headers: { Origin: origin, "X-Commerce-Admin": "1" },
        data: {
          workspace: { ...theme.emptyTheme, templates: [template] },
          activeId: template.id,
          context: "custom",
        },
      },
    );
    assert.equal(response.status(), 200, await response.text());
    const preview = await context.newPage();
    const errors = [];
    preview.on("pageerror", (error) => errors.push(error.message));
    try {
      await preview.goto(origin + (await response.json()).path, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      const tab = preview.getByRole("tab", { name: "Details", exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await preview.evaluate(() => {
        const iframe = document.createElement("iframe");
        iframe.title = "Sandbox media regression";
        iframe.style.cssText =
          "position:fixed;inset:0;width:100vw;height:100vh;z-index:10000;background:white;border:0";
        iframe.sandbox = "allow-scripts allow-same-origin allow-presentation";
        iframe.src = location.href;
        document.body.append(iframe);
      });
      const sandbox = preview.frameLocator(
        'iframe[title="Sandbox media regression"]',
      );
      const sandboxTab = sandbox.getByRole("tab", {
        name: "Details",
        exact: true,
      });
      await sandboxTab.click();
      await expect(sandboxTab).toHaveAttribute("aria-selected", "true");
      await expect(
        sandbox.getByLabel("Video player", { exact: true }),
      ).toHaveAttribute("disableremoteplayback", "");
      assert.deepEqual(errors, []);
    } finally {
      await preview.close();
    }
    console.log("PASS: Theme Builder native RSC preflight and Tabs hydration");
  }
  await page.goto(`${origin}/cms/builder-lab/theme`, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page
    .getByRole("heading", { name: "DS Mart Theme Builder", exact: true })
    .waitFor();
  await expect(page.getByLabel("New template name", { exact: true })).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  const read = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)), themeKey);
  const card = (name) =>
    page
      .locator(".theme-template-card")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const create = async (type, name) => {
    await page.getByLabel("New template name", { exact: true }).fill(name);
    await page
      .getByLabel("New template type", { exact: true })
      .selectOption(type);
    await page
      .getByRole("button", { name: "Create template", exact: true })
      .click();
    await card(name).waitFor();
  };
  for (const type of [
    "header",
    "footer",
    "product",
    "shop",
    "category",
    "search",
    "notFound",
    "custom",
  ])
    await create(type, `Browser ${type}`);
  assert.equal((await read()).templates.length, 8);
  const beforeDuplicate = (await read()).templates.find(
    (t) => t.type === "header",
  );
  await card("Browser header")
    .getByRole("button", { name: "Duplicate", exact: true })
    .click();
  const copy = card("Browser header (copy)");
  await copy.waitFor();
  let library = await read();
  const copied = library.templates.find(
    (t) => t.name === "Browser header (copy)",
  );
  assert.deepEqual(copied.conditions, []);
  const ids = (nodes) =>
    nodes.flatMap((node) => [
      node.props.id,
      ...Object.values(node.props)
        .filter((value) => Array.isArray(value) && value[0]?.type)
        .flatMap(ids),
    ]);
  assert(
    ids(copied.document.content).every(
      (id) => !ids(beforeDuplicate.document.content).includes(id),
    ),
  );
  await copy
    .getByLabel("Conditions for Browser header (copy)", { exact: true })
    .selectOption("entire:");
  await page
    .getByRole("status")
    .filter({ hasText: "Conflicting Header" })
    .waitFor();
  assert.deepEqual(
    (await read()).templates.find((t) => t.id === copied.id).conditions,
    [],
  );
  await copy.getByRole("button", { name: "Rename", exact: true }).click();
  await page
    .getByLabel("Rename template name", { exact: true })
    .fill("Renamed local header");
  await page.getByRole("button", { name: "Save name", exact: true }).click();
  await card("Renamed local header")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal((await read()).templates.length, 9);
  await card("Renamed local header")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  assert.equal((await read()).templates.length, 8);
  await page
    .getByLabel("Filter templates", { exact: true })
    .selectOption("header");
  assert.equal(await page.locator(".theme-template-card").count(), 1);
  await page
    .getByLabel("Filter templates", { exact: true })
    .selectOption("all");
  const edit = async (name) => {
    await card(name)
      .getByRole("button", { name: "Edit template", exact: true })
      .click({ timeout: 45000 });
    await page.locator(".builder-lab").waitFor();
    await expect
      .poll(
        () =>
          page
            .locator(".lab-viewport iframe")
            .evaluate((el) =>
              Boolean(el.contentDocument?.querySelector(".lab-theme-context")),
            ),
        { timeout: 45000 },
      )
      .toBe(true);
    await expect(
      page.frameLocator(".lab-viewport iframe").locator(".lab-theme-context"),
    ).toBeVisible();
  };
  const back = () =>
    page
      .getByRole("button", { name: "Back to templates", exact: true })
      .click();
  const add = async (type) => {
    await page.getByLabel("Element to add", { exact: true }).selectOption(type);
    await page
      .getByRole("button", { name: "Add to page", exact: true })
      .click();
    await page
      .getByRole("heading", { name: `${type} settings`, exact: true })
      .waitFor();
  };
  const save = () =>
    page.getByRole("button", { name: "Save template", exact: true }).click();
  const frame = () => page.frameLocator(".lab-viewport iframe");
  await edit("Browser header");
  await add("Heading");
  await page.getByRole("tab", { name: "Content", exact: true }).click();
  await page
    .locator(".lab-inspector")
    .getByLabel("text", { exact: true })
    .fill("Shared browser header");
  await save();
  await page
    .locator(".lab-inspector")
    .getByLabel("text", { exact: true })
    .fill("Unsaved change");
  await page
    .getByRole("button", { name: "Restore template", exact: true })
    .click();
  await expect(
    frame().getByText("Shared browser header", { exact: true }),
  ).toBeVisible();
  await back();
  await edit("Browser product");
  await expect(
    frame()
      .locator('[data-theme-region="header"]')
      .getByText("Shared browser header", { exact: true }),
  ).toBeVisible();
  await expect(frame().locator('[data-theme-region="footer"]')).toBeVisible();
  await page
    .getByLabel("Theme preview context", { exact: true })
    .selectOption("productBag");
  await expect(
    frame().locator('[data-theme-placeholder="ProductPrice"]'),
  ).toContainText("1,890");
  await expect(
    frame().locator('[data-theme-placeholder="ProductTitle"]'),
  ).toContainText("Canvas travel bag");
  const order = await frame()
    .locator("[data-theme-region]")
    .evaluateAll((nodes) => nodes.map((el) => el.dataset.themeRegion));
  assert.deepEqual(order, ["header", "editing", "footer"]);
  await page.getByRole("button", { name: "Mobile", exact: true }).click();
  assert.equal(
    await frame()
      .locator("body")
      .evaluate(() => innerWidth),
    390,
  );
  assert(
    await frame()
      .locator('[data-theme-placeholder="ProductImage"]')
      .evaluate((el) => el.getBoundingClientRect().width <= innerWidth),
  );
  await save();
  await back();
  await edit("Browser shop");
  await page.getByRole("button", { name: "Mobile", exact: true }).click();
  assert.equal(
    (
      await frame()
        .locator(".lab-theme-product-grid")
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns)
    ).split(" ").length,
    1,
  );
  await back();
  await card("Browser header")
    .getByLabel("Conditions for Browser header", { exact: true })
    .selectOption("custom:");
  await edit("Browser product");
  assert.equal(
    await frame().locator('[data-theme-region="header"]').count(),
    0,
  );
  await back();
  await edit("Browser custom");
  await expect(
    frame()
      .locator('[data-theme-region="header"]')
      .getByText("Shared browser header", { exact: true }),
  ).toBeVisible();
  await add("Tabs");
  await save();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const tabs = frame().getByRole("tab", { name: "Details", exact: true });
  await tabs.click();
  await expect(tabs).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("button", { name: "Render on server", exact: true })
    .click();
  const server = page.frameLocator('iframe[title="Server rendered document"]');
  await server
    .getByText("Shared browser header", { exact: true })
    .waitFor({ timeout: 45000 });
  await expect(
    server.getByText("Browser footer · design draft", { exact: true }).first(),
  ).toBeVisible();
  const serverTab = server.getByRole("tab", { name: "Details", exact: true });
  await serverTab.click();
  await expect(serverTab).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("button", { name: "Close server preview", exact: true })
    .click();
  await back();
  await card("Browser custom")
    .getByRole("button", { name: "Preview template", exact: true })
    .click();
  const composition = page.frameLocator(".theme-preview-frame iframe");
  await expect(
    composition.getByText("Shared browser header", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close theme preview", exact: true })
    .click();
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), pageKey),
    originalPage,
    "page document untouched",
  );
  const saved = await read();
  await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
  await page
    .getByRole("button", { name: "Restore template library", exact: true })
    .click();
  await card("Browser custom").waitFor();
  assert.deepEqual(await read(), saved);
  await context.addCookies([
    {
      name: "commerce_admin_session",
      value: "admin-other",
      domain: "127.0.0.1",
      path: "/api/v1",
    },
  ]);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
  await page
    .getByRole("button", { name: "Restore template library", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "No saved template library" })
    .waitFor();
  assert.equal(await page.locator(".theme-template-card").count(), 0);
  await create("custom", "Other admin draft");
  assert.equal((await read()).templates.length, 8);
  await context.addCookies([
    {
      name: "commerce_admin_session",
      value: "admin",
      domain: "127.0.0.1",
      path: "/api/v1",
    },
  ]);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
  await page
    .getByRole("button", { name: "Restore template library", exact: true })
    .click();
  await card("Browser custom").waitFor();
  assert.deepEqual(await read(), saved);
  await page.screenshot({
    path: fileURLToPath(
      new URL("../.next-builder-lab/theme-manager.png", import.meta.url),
    ),
  });
  console.log(
    `PASS: Theme Builder eight template types, edit/restore, unique duplicate IDs, rename/confirmed delete, conflict rejection, context fixtures, conditional header/footer ordering, actual mobile iframe/grid, interactive composition and ${nativeNext ? "native RSC" : "shared SSR fixture"} preview, per-admin storage and legacy page isolation.`,
  );
}
