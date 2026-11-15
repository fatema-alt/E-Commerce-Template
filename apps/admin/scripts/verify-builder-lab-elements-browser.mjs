import assert from "node:assert/strict";
import { createServer } from "node:http";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Render } from "@puckeditor/core/rsc";
import { chromium } from "playwright";
import { load } from "./builder-lab-fixtures.mjs";

// This tests actual shared SSR markup/CSS without a concurrent Next compiler.
// It supplements, and never substitutes for, the full Next/editor suite.
const { labConfig } = load("config");
const { validateDocument } = load("document");
const { extendedComponents } = load("elements");
const node = (type, id, props = {}) => ({
  type,
  props: { ...labConfig.components[type].defaultProps, id, ...props },
});
const data = validateDocument({
  root: { props: {} },
  content: [
    ...Object.keys(labConfig.components).map((type) =>
      node(type, `ssr-${type}`),
    ),
    node("Section", "ssr-layout-fixture", {
      content: [
        node("ResponsiveGrid", "ssr-grid-fixture", {
          content: [
            node("Heading", "ssr-grid-one"),
            node("Paragraph", "ssr-grid-two"),
            node("FeatureCard", "ssr-grid-three"),
          ],
        }),
        node("FlexLayout", "ssr-flex-fixture", {
          content: [
            node("Badge", "ssr-flex-one"),
            node("Badge", "ssr-flex-two"),
          ],
        }),
      ],
    }),
  ],
});
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Shared element presentation regression</title><style>html,body{margin:0;padding:0;background:white}</style></head><body>${renderToStaticMarkup(React.createElement(Render, { config: labConfig, data }))}</body></html>`;
const server = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.url === "/globe.svg") {
    res.setHeader("Content-Type", "image/svg+xml");
    res.end(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect width="240" height="160" fill="#eef2ff"/><circle cx="120" cy="80" r="50" fill="#6366f1"/></svg>',
    );
    return;
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(html);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.BUILDER_LAB_BROWSER ||
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
    args: ["--disable-gpu", "--renderer-process-limit=1"],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await context.route("https://**", (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`, {
    waitUntil: "domcontentloaded",
  });
  const grid = page.locator(
    '[data-lab-id="ssr-grid-fixture"] .lab-breakpoint-grid',
  );
  for (const [width, columns] of [
    [1280, 3],
    [768, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => innerWidth), width);
    assert.equal(
      (
        await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
      ).split(" ").length,
      columns,
    );
    for (const type of Object.keys(labConfig.components)) {
      const element = page.locator(`[data-lab-id="ssr-${type}"]`);
      assert.equal(await element.count(), 1, `${type}: shared SSR markup`);
      assert(await element.isVisible(), `${type}: ${width}px visibility`);
      assert(
        await element.evaluate(
          (el) => el.getBoundingClientRect().width <= innerWidth,
        ),
        `${type}: ${width}px bounded width`,
      );
    }
    if (width === 390) {
      for (const type of ["ImageGallery", "TestimonialGrid"])
        assert.equal(
          (
            await page
              .locator(`[data-lab-id="ssr-${type}"] .lab-responsive-cards`)
              .evaluate((el) => getComputedStyle(el).gridTemplateColumns)
          ).split(" ").length,
          1,
        );
      assert.equal(
        await page
          .locator('[data-lab-id="ssr-flex-fixture"] .lab-flex-layout')
          .evaluate((el) => getComputedStyle(el).flexDirection),
        "column",
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "mobile document has no horizontal overflow",
      );
    }
  }
  const details = page.locator('[data-lab-id="ssr-Accordion"] details').first();
  assert.notEqual(await details.getAttribute("open"), null);
  await details.locator("summary").click();
  assert.equal(await details.getAttribute("open"), null);
  await details.locator("summary").focus();
  await details.locator("summary").press("Enter");
  assert.notEqual(await details.getAttribute("open"), null);
  assert.equal(
    await page
      .locator('[data-lab-id="ssr-YouTubeEmbed"] iframe')
      .getAttribute("src"),
    "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ",
  );
  assert.equal(
    await page
      .locator('[data-lab-id="ssr-VimeoEmbed"] iframe')
      .getAttribute("src"),
    "https://player.vimeo.com/video/76979871",
  );
  assert.equal(
    await page
      .locator('[data-lab-id="ssr-Video"] video')
      .evaluate((el) => el.controls && !el.autoplay && el.preload === "none"),
    true,
  );
  assert.equal(
    await page
      .locator('[data-lab-id="ssr-Tabs"] [role=tab][aria-selected=true]')
      .innerText(),
    "Overview",
  );
  assert.equal(
    await page
      .locator('[data-lab-id="ssr-Testimonial"]')
      .getByRole("img", { name: "5 out of 5 stars", exact: true })
      .count(),
    1,
    "ratings have an accessible name",
  );
  // There is intentionally no client hydration in this SSR presentation test.
  // Tab interaction and native Next hydration remain full-suite assertions.
  assert.deepEqual(errors, []);
  console.log(
    `PASS: shared SSR presentation for 35 widgets (${Object.keys(extendedComponents).length} new), actual 1280/768/390 media queries, grid/flex mobile stacking, no mobile overflow, native disclosure keyboard interaction and canonical media DOM. This is not the Next/editor lifecycle suite.`,
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
