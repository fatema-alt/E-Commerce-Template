import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { load } from "./builder-lab-fixtures.mjs";
export async function verifyDesignSystem(page, context, origin) {
  const model = load("design-tokens"),
    { labConfig } = load("config"),
    docs = load("document"),
    theme = load("theme-document");
  const designKey = `${model.designStorageKey}:lab-fixture`,
    pageKey = `${docs.storageKey}:lab-fixture`,
    themeKey = `${theme.themeStorageKey}:lab-fixture`;
  const original = await page.evaluate(
    (keys) => keys.map((key) => localStorage.getItem(key)),
    [designKey, pageKey, themeKey],
  );
  const previewRequest = {
    format: "ds-mart-design-preview",
    version: 1,
    kind: "samples",
    tokens: model.defaultDesign,
    content: "",
  };
  const response = await context.request.post(
    origin + "/api/v1/builder-lab/design-render",
    {
      headers: { Origin: origin, "X-Commerce-Admin": "1" },
      data: previewRequest,
    },
  );
  assert.equal(response.status(), 200, await response.text());
  const preflight = await context.newPage();
  await preflight.goto(origin + (await response.json()).path, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await preflight
    .getByRole("heading", {
      name: "Heading 1 - Design your storefront",
      exact: true,
    })
    .waitFor();
  await preflight.close();
  await page.goto(origin + "/cms/builder-lab/design", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page
    .getByRole("heading", { name: "DS Mart Design System", exact: true })
    .waitFor();
  const frame = page.frameLocator('iframe[title="Design system live preview"]');
  const inspector = page.getByRole("complementary", {
    name: "Design token inspector",
  });
  const section = async (name) =>
    page
      .getByRole("navigation", { name: "Design sections" })
      .getByRole("button", { name, exact: true })
      .click();
  const field = (name) => inspector.getByLabel(name, { exact: true });
  await expect(
    frame.locator('[data-lab-id="sample-button-primary"]'),
  ).toHaveCSS("background-color", "rgb(79, 70, 229)");
  await field("primary hex").fill("#e11d48");
  await expect(
    frame.locator('[data-lab-id="sample-button-primary"]'),
  ).toHaveCSS("background-color", "rgb(225, 29, 72)");
  await field("primary hex").fill("invalid");
  await expect(
    page.locator(".design-workspace").getByRole("alert"),
  ).toContainText("hex");
  await expect(
    page.getByRole("button", { name: "Save design", exact: true }),
  ).toBeDisabled();
  await expect(
    frame.locator('[data-lab-id="sample-button-primary"]'),
  ).toHaveCSS("background-color", "rgb(225, 29, 72)");
  await field("primary hex").fill("#e11d48");
  await field("Custom color name").fill("brand");
  await page
    .getByRole("button", { name: "Add custom color", exact: true })
    .click();
  await field("brand hex").fill("#123456");
  await expect(
    frame.locator(".ds-swatch").filter({ hasText: "brand" }).locator("i"),
  ).toHaveCSS("background-color", "rgb(18, 52, 86)");
  await section("Typography");
  await field("Primary Font").selectOption("serif");
  await field("Font size (px)").fill("60");
  await expect(frame.locator('[data-lab-id="sample-h1"]')).toHaveCSS(
    "font-size",
    "60px",
  );
  await expect(frame.locator('[data-lab-id="sample-h1"]')).toHaveCSS(
    "font-family",
    /Georgia/,
  );
  await field("Token device").selectOption("mobile");
  await field("Font size (px)").fill("24");
  await page.getByRole("button", { name: "mobile", exact: true }).click();
  await expect(frame.locator('[data-lab-id="sample-h1"]')).toHaveCSS(
    "font-size",
    "24px",
  );
  assert.equal(await frame.locator("body").evaluate(() => innerWidth), 390);
  await section("Layout & Spacing");
  await field("sectionPadding (px)").fill("21");
  await expect(frame.locator(".ds-samples")).toHaveCSS("padding-top", "21px");
  await section("Buttons");
  await field("Button variant").selectOption("secondary");
  await field("radius").fill("18");
  await expect(
    frame.locator('[data-lab-id="sample-button-secondary"]'),
  ).toHaveCSS("border-radius", "18px");
  await section("Cards");
  await field("padding").fill("30");
  await expect(frame.locator('[data-lab-id="sample-card-content"]')).toHaveCSS(
    "padding-top",
    "30px",
  );
  await section("Forms");
  await field("height").fill("60");
  await field("focusWidth").fill("3");
  await expect(frame.getByLabel("Sample label", { exact: true })).toHaveCSS(
    "min-height",
    "60px",
  );
  await frame.getByLabel("Sample label", { exact: true }).focus();
  await expect(frame.getByLabel("Sample label", { exact: true })).toHaveCSS(
    "outline-width",
    "3px",
  );
  await section("Borders & Shadows");
  await field("radius").fill("16");
  await expect(frame.locator(".ds-border-sample")).toHaveCSS(
    "border-radius",
    "16px",
  );
  await section("Responsive Settings");
  await field("Mobile maximum (px)").fill("700");
  await page.getByRole("button", { name: "Save design", exact: true }).click();
  const saved = await page.evaluate(
    (key) => localStorage.getItem(key),
    designKey,
  );
  assert(saved);
  assert.deepEqual(
    await page.evaluate(
      (keys) => keys.map((key) => localStorage.getItem(key)),
      [pageKey, themeKey],
    ),
    original.slice(1),
  );
  await page
    .getByRole("button", { name: "Reset to defaults", exact: true })
    .click();
  await expect(
    frame.locator('[data-lab-id="sample-button-primary"]'),
  ).toHaveCSS("background-color", "rgb(79, 70, 229)");
  await page
    .getByRole("button", { name: "Restore design", exact: true })
    .click();
  await expect(
    frame.locator('[data-lab-id="sample-button-primary"]'),
  ).toHaveCSS("background-color", "rgb(225, 29, 72)");
  await page
    .getByRole("button", { name: "Server design preview", exact: true })
    .click();
  const server = page.frameLocator('iframe[title="Server design tokens"]');
  await expect(
    server.locator('[data-lab-id="sample-button-primary"]'),
  ).toHaveCSS("background-color", "rgb(225, 29, 72)");
  await page
    .getByRole("button", { name: "Close design preview", exact: true })
    .click();
  // A temporary test document exercises actual page binding without altering saved legacy fixtures.
  const block = (type, id, props = {}) => ({
    type,
    props: {
      ...structuredClone(labConfig.components[type].defaultProps),
      id,
      ...props,
    },
  });
  const binding = {
    designMode: "global",
    designColor: "primary",
    designTypography: "h1",
    designSpacing: "local",
    designWidth: "narrow",
  };
  const data = {
    root: { props: {} },
    content: [
      block("Section", "design-parent", {
        designMode: "global",
        designColor: "primary",
        content: [
          block("Heading", "design-heading", {
            ...binding,
            text: "Global binding fixture",
          }),
          block("RichText", "design-rich", {
            ...binding,
            text: "Shared rich text typography",
          }),
          block("Paragraph", "design-inherit", {
            designMode: "inherit",
            text: "Inherited fixture",
          }),
          block("Heading", "design-local", {
            text: "Local fixture",
            color: "#abcdef",
          }),
        ],
      }),
    ],
  };
  await page.evaluate(
    ([key, json]) => localStorage.setItem(key, json),
    [pageKey, docs.serializeDocument(data)],
  );
  await page.goto(origin + "/cms/builder-lab", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page
    .getByRole("button", { name: "Restore test document", exact: true })
    .click();
  const canvas = page.frameLocator(".lab-viewport iframe");
  await expect(canvas.locator('[data-lab-id="design-heading"]')).toHaveCSS(
    "max-width",
    "720px",
  );
  await expect(
    canvas.locator('[data-lab-id="design-rich"] .lab-rich-text'),
  ).toHaveCSS("font-size", "60px");
  await expect(canvas.locator('[data-lab-id="design-heading"]')).toHaveCSS(
    "color",
    "rgb(225, 29, 72)",
  );
  await expect(canvas.locator('[data-lab-id="design-local"]')).toHaveCSS(
    "color",
    "rgb(171, 205, 239)",
  );
  await expect(canvas.locator('[data-lab-id="design-inherit"]')).toHaveCSS(
    "color",
    "rgb(225, 29, 72)",
  );
  // A saved-design storage event updates an already mounted editor without editing its document.
  const changed = model.deserializeDesign(saved);
  changed.colors.primary = "#0d9488";
  await page.evaluate(
    ([key, json]) => {
      localStorage.setItem(key, json);
      window.dispatchEvent(new Event("ds-mart:lab-design-changed"));
    },
    [designKey, model.serializeDesign(changed)],
  );
  await expect(canvas.locator('[data-lab-id="design-heading"]')).toHaveCSS(
    "color",
    "rgb(13, 148, 136)",
  );
  await expect(canvas.locator('[data-lab-id="design-local"]')).toHaveCSS(
    "color",
    "rgb(171, 205, 239)",
  );
  await page
    .getByRole("button", { name: "Render on server", exact: true })
    .click();
  const pageServer = page.frameLocator(
    'iframe[title="Server rendered document"]',
  );
  await expect(pageServer.locator('[data-lab-id="design-heading"]')).toHaveCSS(
    "color",
    "rgb(13, 148, 136)",
  );
  await page
    .getByRole("button", { name: "Close server preview", exact: true })
    .click();
  let n = 0;
  const template = theme.createTemplate(
    "custom",
    "Global theme fixture",
    () => `design-template-${++n}`,
  );
  template.conditions = [{ scope: "custom", target: "" }];
  template.document.content = [
    block("Heading", "design-theme-heading", {
      ...binding,
      text: "Theme global fixture",
    }),
  ];
  await page.evaluate(
    ([key, json]) => localStorage.setItem(key, json),
    [
      themeKey,
      theme.serializeThemeWorkspace({
        ...theme.emptyTheme,
        templates: [template],
      }),
    ],
  );
  await page.goto(origin + "/cms/builder-lab/theme", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page
    .getByRole("button", { name: "Restore template library", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Edit template", exact: true })
    .click();
  await expect(
    page
      .frameLocator(".lab-viewport iframe")
      .locator('[data-lab-id="design-theme-heading"]'),
  ).toHaveCSS("color", "rgb(13, 148, 136)");
  await page
    .getByRole("button", { name: "Render on server", exact: true })
    .click();
  await expect(
    page
      .frameLocator('iframe[title="Server rendered document"]')
      .locator(".lab-theme-context"),
  ).toContainText("Custom page example");
  await expect(
    page
      .frameLocator('iframe[title="Server rendered document"]')
      .getByText("Theme global fixture", { exact: true }),
  ).toHaveCSS("color", "rgb(13, 148, 136)");
  await context.addCookies([
    {
      name: "commerce_admin_session",
      value: "admin-other",
      domain: "127.0.0.1",
      path: "/api/v1",
    },
  ]);
  await page.goto(origin + "/cms/builder-lab/design", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await page
    .getByRole("button", { name: "Restore design", exact: true })
    .click();
  await expect(
    page.getByText("No saved design system for this admin", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("primary hex", { exact: true }).fill("#000000");
  await page.getByRole("button", { name: "Save design", exact: true }).click();
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), designKey),
    model.serializeDesign(changed),
  );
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
    .getByRole("button", { name: "Restore design", exact: true })
    .click();
  await expect(page.getByLabel("primary hex", { exact: true })).toHaveValue(
    "#0d9488",
  );
  await page.screenshot({
    path: fileURLToPath(
      new URL("../.next-builder-lab/design-system.png", import.meta.url),
    ),
  });
  await page.evaluate(
    ([keys, values]) =>
      keys.forEach((key, i) =>
        values[i] === null
          ? localStorage.removeItem(key)
          : localStorage.setItem(key, values[i]),
      ),
    [[designKey, pageKey, themeKey], original],
  );
  console.log(
    "PASS: Design System color/typography/responsive/spacing/button/card/form controls, live iframe, invalid tokens, save/restore/reset, per-admin isolation, automatic page/theme bindings, local/inherited styles and native Next token previews.",
  );
}
