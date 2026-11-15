import assert from "node:assert/strict";
import { createServer } from "node:http";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Render } from "@puckeditor/core/rsc";
import { chromium } from "playwright";
import { load } from "./builder-lab-fixtures.mjs";
const { labConfig } = load("config"),
  { validateDocument } = load("document"),
  model = load("design-tokens");
const tokens = structuredClone(model.defaultDesign);
tokens.colors.primary = "#123456";
for (const [device, size] of [
  ["desktop", 22],
  ["tablet", 20],
  ["mobile", 18],
])
  tokens.typography.body[device].size = size;
const data = validateDocument({
  root: { props: {} },
  content: Object.keys(labConfig.components).map((type) => ({
    type,
    props: {
      ...structuredClone(labConfig.components[type].defaultProps),
      id: `global-${type}`,
      designMode: "global",
      designColor: "primary",
      designTypography: "body",
      designSpacing: ["Button", "FeatureCard"].includes(type)
        ? "space5"
        : "local",
      ...(type === "Heading" ? { designWidth: "narrow" } : {}),
    },
  })),
});
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body>${renderToStaticMarkup(React.createElement(Render, { config: labConfig, data, metadata: { designSystem: model.serializeDesign(tokens) } }))}</body></html>`;
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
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
  const context = await browser.newContext();
  await context.route("https://**", (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`, {
    waitUntil: "domcontentloaded",
  });
  for (const [width, size] of [
    [1280, 22],
    [768, 20],
    [390, 18],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    for (const type of ["Button", "FeatureCard"])
      assert.equal(
        await page
          .locator(`[data-lab-id="global-${type}"]`)
          .evaluate((el) => getComputedStyle(el).paddingTop),
        "32px",
      );
    assert.equal(
      await page
        .locator('[data-lab-id="global-Heading"]')
        .evaluate((el) => getComputedStyle(el).maxWidth),
      width === 390 ? "480px" : "720px",
    );
    for (const type of Object.keys(labConfig.components)) {
      const element = page.locator(`[data-lab-id="global-${type}"]`);
      assert.deepEqual(
        await element.evaluate((el) => [
          getComputedStyle(el).color,
          getComputedStyle(el).fontSize,
        ]),
        ["rgb(18, 52, 86)", `${size}px`],
        `${type}: real global tokens at ${width}`,
      );
    }
    for (const [type, selector] of [
      ["RichText", ".lab-rich-text"],
      ["Blockquote", "blockquote"],
      ["Counter", ".lab-counter"],
      ["PricingCard", ".lab-price"],
      ["FeatureCard", "h3"],
    ])
      assert.equal(
        await page
          .locator(`[data-lab-id="global-${type}"] ${selector}`)
          .evaluate((el) => getComputedStyle(el).fontSize),
        `${size}px`,
        `${type}: inner typography uses shared token`,
      );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: actual global colors and responsive typography on all 35 shared widget renderers, including inner rich text, quotes, counters, prices and card headings at 1280/768/390px.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
