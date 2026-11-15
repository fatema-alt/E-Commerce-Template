import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";
import { load } from "./builder-lab-fixtures.mjs";
export async function verifyLibrary(page, context, origin) {
  const { labConfig } = load("config"),
    document = load("document"),
    { libraryKey } = load("library-document");
  const key = `${document.storageKey}:lab-fixture`,
    savedKey = `${libraryKey}:lab-fixture`;
  const themeModel = load("theme-document"),
    themeKey = `${themeModel.themeStorageKey}:lab-fixture`;
  const old = await page.evaluate(
    (keys) => keys.map((k) => localStorage.getItem(k)),
    [key, savedKey, themeKey],
  );
  const headers = {
    Origin: origin,
    "X-Commerce-Admin": "1",
    "Content-Type": "image/png",
    "X-File-Name": "test.png",
  };
  const image = await sharp({
    create: { width: 96, height: 64, channels: 3, background: "#6366f1" },
  })
    .png()
    .toBuffer();
  const video = readFileSync(new URL("./fixtures/flower.mp4", import.meta.url));
  // Warm new route graphs before editing, retaining the existing cold-dev limitation.
  assert.equal(
    (await context.request.get(`${origin}/api/v1/builder-lab/media`)).status(),
    200,
  );
  const preflight = await context.request.post(
    `${origin}/api/v1/builder-lab/render`,
    {
      headers: { Origin: origin, "X-Commerce-Admin": "1" },
      data: JSON.parse(document.serializeDocument(document.initialDocument)),
    },
  );
  assert.equal(preflight.status(), 200, await preflight.text());
  assert.equal(
    (
      await context.request.get(`${origin}${(await preflight.json()).path}`)
    ).status(),
    200,
  );
  const uploaded = [];
  try {
    for (let i = 0; i < 9; i++) {
      const r = await context.request.post(
        `${origin}/api/v1/builder-lab/media`,
        {
          headers: { ...headers, "X-File-Name": `sample-${i}.png` },
          data: image,
        },
      );
      assert.equal(r.status(), 201, await r.text());
      uploaded.push(await r.json());
    }
    const bad = await context.request.post(
      `${origin}/api/v1/builder-lab/media`,
      { headers, data: Buffer.from("MZ invalid image") },
    );
    assert.equal(bad.status(), 400);
    assert.equal(
      (
        await context.request.post(`${origin}/api/v1/builder-lab/media`, {
          headers: { ...headers, Origin: "https://evil.invalid" },
          data: image,
        })
      ).status(),
      403,
    );
    assert.equal(
      (
        await context.request.get(`${origin}${uploaded[0].url}`, {
          headers: { Cookie: "commerce_admin_session=admin-other" },
        })
      ).status(),
      404,
    );
    assert.equal(
      (await context.request.get(`${origin}${uploaded[0].url}`)).status(),
      200,
    );
    await page.goto(`${origin}/cms/builder-lab`, {
      waitUntil: "domcontentloaded",
    });
    await page.locator(".builder-lab").waitFor();
    await page.evaluate((k) => localStorage.removeItem(k), savedKey);
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page.getByLabel("Template category").selectOption("page");
    await expect(page.locator(".lab-library-card")).toHaveCount(7);
    await page
      .getByRole("button", { name: "Preview About Us", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Template preview", exact: true }),
    ).toContainText("Good things, chosen with care");
    await page
      .getByRole("button", { name: "Close template preview", exact: true })
      .click();
    await page
      .locator(".lab-library-card")
      .filter({
        has: page.getByRole("heading", { name: "About Us", exact: true }),
      })
      .getByRole("button", { name: "Replace page", exact: true })
      .click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    let before = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)).data,
      key,
    );
    assert.equal(
      before.content[0].props.id,
      "section-demo",
      "cancel preserves current document",
    );
    await page
      .locator(".lab-library-card")
      .filter({
        has: page.getByRole("heading", { name: "About Us", exact: true }),
      })
      .getByRole("button", { name: "Replace page", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm replacement", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    before = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)).data,
      key,
    );
    assert.equal(before.content.length, 3);
    await page
      .getByLabel("Template name", { exact: true })
      .fill("My saved full page");
    await page
      .getByRole("button", { name: "Save full document", exact: true })
      .click();
    await page.getByRole("button", { name: "Navigator", exact: true }).click();
    await page
      .locator(`[data-puck-layer-tree-id="${before.content[0].props.id}"]`)
      .getByText("Section", { exact: true })
      .first()
      .click();
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page
      .getByRole("button", { name: "Restore library", exact: true })
      .click();
    await page
      .getByLabel("Template name", { exact: true })
      .fill("My selected section");
    await page
      .getByRole("button", { name: "Save selected tree", exact: true })
      .click();
    await page.getByLabel("Template category").selectOption("mine");
    await expect(page.locator(".lab-library-card")).toHaveCount(2);
    await context.addCookies([
      {
        name: "commerce_admin_session",
        value: "admin-other",
        domain: "127.0.0.1",
        path: "/api/v1",
      },
    ]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page
      .getByRole("button", { name: "Restore library", exact: true })
      .click();
    await page.getByLabel("Template category").selectOption("mine");
    await expect(page.locator(".lab-library-card")).toHaveCount(0);
    await context.addCookies([
      {
        name: "commerce_admin_session",
        value: "admin",
        domain: "127.0.0.1",
        path: "/api/v1",
      },
    ]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page
      .getByRole("button", { name: "Restore library", exact: true })
      .click();
    await page.getByLabel("Template category").selectOption("mine");
    await expect(page.locator(".lab-library-card")).toHaveCount(2);
    // Restore selection after the deliberate account/reload isolation check.
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    await page.getByRole("button", { name: "Navigator", exact: true }).click();
    await page
      .locator(`[data-puck-layer-tree-id="${before.content[0].props.id}"]`)
      .getByText("Section", { exact: true })
      .first()
      .click();
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page
      .getByRole("button", { name: "Restore library", exact: true })
      .click();
    await page.getByLabel("Template category").selectOption("mine");
    const selected = page.locator(".lab-library-card").filter({
      has: page.getByRole("heading", {
        name: "My selected section",
        exact: true,
      }),
    });
    await selected.getByRole("button", { name: "Append", exact: true }).click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    const after = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)).data,
      key,
    );
    assert.deepEqual(after.content.slice(0, 3), before.content);
    assert.notEqual(
      after.content[3].props.content[0].props.id,
      before.content[0].props.content[0].props.id,
    );
    await selected
      .getByRole("button", { name: "Duplicate", exact: true })
      .click();
    await expect(page.locator(".lab-library-card")).toHaveCount(3);
    await selected.getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("button", { name: "Confirm delete", exact: true })
      .click();
    await expect(page.locator(".lab-library-card")).toHaveCount(2);
    // Seed a bounded media document and use the actual picker for every supported field.
    const types = [
      "Image",
      "ImageCaption",
      "ImageGallery",
      "Testimonial",
      "Video",
      "YouTubeEmbed",
      "VimeoEmbed",
    ];
    const data = {
      root: { props: {} },
      content: types.map((type) => ({
        type,
        props: {
          ...structuredClone(labConfig.components[type].defaultProps),
          id: `media-${type}`,
        },
      })),
    };
    await page.evaluate(
      ([k, json]) => localStorage.setItem(k, json),
      [key, document.serializeDocument(data)],
    );
    await page
      .getByRole("button", { name: "Restore test document", exact: true })
      .click();
    await page.getByRole("button", { name: "Media", exact: true }).click();
    await page.getByRole("button", { name: "List view", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Grid view", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Grid view", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Next media", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Next media", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Next media", exact: true }),
    ).toBeDisabled();
    await page.getByLabel("Upload media", { exact: true }).setInputFiles({
      name: "editor-image.png",
      mimeType: "image/png",
      buffer: image,
    });
    await page
      .getByRole("heading", { name: "editor-image.png", exact: true })
      .waitFor();
    await page.getByLabel("Media alt text").fill("DS Mart purple sample");
    await page
      .getByLabel("Media caption")
      .fill("Thoughtfully chosen sample image");
    await page
      .getByRole("button", { name: "Save media metadata", exact: true })
      .click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Alt text and caption saved" }),
    ).toBeVisible();
    await page
      .getByLabel("Search media", { exact: true })
      .fill("purple sample");
    await expect(
      page
        .locator(".lab-library button")
        .filter({ hasText: "editor-image.png" }),
    ).toHaveCount(1);
    const imageUrl = await page
      .locator('section[aria-label="Selected media"] img')
      .getAttribute("src");
    for (const [type, target] of [
      ["Image", "image"],
      ["ImageCaption", "image"],
      ["ImageGallery", "gallery"],
      ["Testimonial", "avatar"],
      ["Video", "poster"],
      ["YouTubeEmbed", "poster"],
      ["VimeoEmbed", "poster"],
    ]) {
      await page
        .getByRole("button", { name: "Navigator", exact: true })
        .click();
      await page
        .locator(`[data-puck-layer-tree-id="media-${type}"]`)
        .getByText(labConfig.components[type].label || type, { exact: true })
        .first()
        .click();
      await page.getByRole("button", { name: "Media", exact: true }).click();
      await page
        .getByLabel("Search media", { exact: true })
        .fill("purple sample");
      await page
        .locator(".lab-library button")
        .filter({ hasText: "editor-image.png" })
        .click();
      await page.getByLabel("Insert media as").selectOption(target);
      await page
        .getByRole("button", { name: "Insert selected media", exact: true })
        .click();
    }
    await page.getByLabel("Upload media", { exact: true }).setInputFiles({
      name: "flower.mp4",
      mimeType: "video/mp4",
      buffer: video,
    });
    await page
      .getByRole("heading", { name: "flower.mp4", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Navigator", exact: true }).click();
    await page
      .locator('[data-puck-layer-tree-id="media-Video"]')
      .getByText("Video", { exact: true })
      .first()
      .click();
    await page.getByRole("button", { name: "Media", exact: true }).click();
    await page.getByLabel("Search media", { exact: true }).fill("flower.mp4");
    await page
      .locator(".lab-library button")
      .filter({ hasText: "flower.mp4" })
      .click();
    await page.getByLabel("Insert media as").selectOption("video");
    await page
      .getByRole("button", { name: "Insert selected media", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save test document", exact: true })
      .click();
    const stored = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)).data,
      key,
    );
    assert.equal(stored.content[0].props.src, imageUrl);
    assert.equal(
      stored.content[1].props.caption,
      "Thoughtfully chosen sample image",
    );
    await page
      .getByRole("button", { name: "Render on server", exact: true })
      .click();
    const frame = page.frameLocator('iframe[title="Server rendered document"]');
    await frame
      .locator('[data-lab-id="media-Image"] img')
      .waitFor({ timeout: 45000 });
    await expect(
      frame.locator('[data-lab-id="media-Image"] img'),
    ).toHaveJSProperty("naturalWidth", 96);
    await expect(
      frame.locator('[data-lab-id="media-ImageCaption"] figcaption'),
    ).toHaveText("Thoughtfully chosen sample image");
    const player = frame.locator('[data-lab-id="media-Video"] video');
    await player.evaluate((v) => {
      v.muted = true;
      v.load();
    });
    await expect(player).toHaveJSProperty("videoWidth", 960);
    await player.evaluate(async (v) => {
      v.muted = true;
      await v.play();
    });
    await expect
      .poll(() => player.evaluate((v) => v.currentTime))
      .toBeGreaterThan(0.05);
    await page
      .getByRole("button", { name: "Close server preview", exact: true })
      .click();
    await page.screenshot({
      path: fileURLToPath(
        new URL("../.next-builder-lab/library-media.png", import.meta.url),
      ),
    });
    let next = 0;
    const header = themeModel.createTemplate(
      "header",
      "Media logo header",
      () => `media-header-${++next}`,
    );
    header.conditions = [{ scope: "entire", target: "" }];
    const warmTheme = await context.request.post(
      `${origin}/api/v1/builder-lab/theme-render`,
      {
        headers: { Origin: origin, "X-Commerce-Admin": "1" },
        data: {
          workspace: { ...themeModel.emptyTheme, templates: [header] },
          activeId: header.id,
          context: "home",
        },
      },
    );
    assert.equal(warmTheme.status(), 200, await warmTheme.text());
    assert.equal(
      (
        await context.request.get(`${origin}${(await warmTheme.json()).path}`)
      ).status(),
      200,
    );
    await page.evaluate(
      ([k, json]) => localStorage.setItem(k, json),
      [
        themeKey,
        themeModel.serializeThemeWorkspace({
          ...themeModel.emptyTheme,
          templates: [header],
        }),
      ],
    );
    await page.goto(`${origin}/cms/builder-lab/theme`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .getByRole("button", { name: "Restore template library", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Edit template", exact: true })
      .click();
    await page.getByRole("button", { name: "Navigator", exact: true }).click();
    const headerRow = page.locator(
      `[data-puck-layer-tree-id="${header.document.content[0].props.id}"]`,
    );
    await headerRow
      .getByRole("button", { name: "Expand", exact: true })
      .first()
      .click();
    await page
      .locator(
        `[data-puck-layer-tree-id="${header.document.content[0].props.content[0].props.id}"]`,
      )
      .getByText("Logo placeholder", { exact: true })
      .first()
      .click();
    await page.getByRole("button", { name: "Media", exact: true }).click();
    await page
      .getByLabel("Search media", { exact: true })
      .fill("purple sample");
    await page
      .locator(".lab-library button")
      .filter({ hasText: "editor-image.png" })
      .click();
    await page.getByLabel("Insert media as").selectOption("logo");
    await page
      .getByRole("button", { name: "Insert selected media", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save template", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Render on server", exact: true })
      .click();
    const logo = page
      .frameLocator('iframe[title="Server rendered document"]')
      .locator('img[alt="DS Mart purple sample"]');
    await logo.waitFor({ timeout: 45000 });
    await expect(logo).toHaveJSProperty("naturalWidth", 96);
    await page
      .getByRole("button", { name: "Close server preview", exact: true })
      .click();
    await page.getByRole("button", { name: "Templates", exact: true }).click();
    await page
      .getByRole("button", { name: "Browse saved theme drafts", exact: true })
      .click();
    await expect(page.locator(".lab-library-card")).toHaveCount(1);
    // Another admin cannot restore this user's library.
    await page.evaluate((k) => {
      if (localStorage.getItem(`${k}:lab-other`) !== null)
        throw new Error("Unexpected other-admin library");
    }, libraryKey);
    console.log(
      "PASS: template confirmation/save/tree/append/IDs/duplicate/delete, real image/video upload, search/pagination/metadata, seven media widgets and native authenticated media decoding.",
    );
  } finally {
    const all = await context.request.get(`${origin}/api/v1/builder-lab/media`);
    if (all.ok()) {
      let response = await all.json();
      for (let p = 1; p <= Math.ceil(response.total / 8); p++) {
        response = await (
          await context.request.get(
            `${origin}/api/v1/builder-lab/media?page=${p}`,
          )
        ).json();
        uploaded.push(...response.items);
      }
    }
    for (const a of uploaded)
      await context.request.delete(
        `${origin}/api/v1/builder-lab/media/${a.id}`,
        { headers },
      );
    await page
      .evaluate(
        ([keys, values]) =>
          keys.forEach((k, i) =>
            values[i] === null
              ? localStorage.removeItem(k)
              : localStorage.setItem(k, values[i]),
          ),
        [[key, savedKey, themeKey], old],
      )
      .catch(() => {});
  }
}
