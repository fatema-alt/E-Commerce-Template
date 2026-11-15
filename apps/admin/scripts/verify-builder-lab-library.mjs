import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { load } from "./builder-lab-fixtures.mjs";
const lib = load("library-document"),
  media = load("media-server"),
  routes = load("media-route"),
  itemRoute = load("media-item-route"),
  { labConfig } = load("config"),
  { themeConfig } = load("theme-config"),
  { applyMedia } = load("media-document");
assert.equal(lib.starterTemplates.length, 17);
for (const item of lib.starterTemplates)
  lib.validateLibrary({ ...lib.emptyLibrary, items: [item] });
const section = lib.starterTemplates[0],
  current = structuredClone(section.document);
let i = 0;
const nextId = () => `new-${++i}`;
const appended = lib.insertLibraryItem(
  current,
  section,
  "append",
  undefined,
  undefined,
  nextId,
);
assert.equal(appended.content.length, 2);
assert.deepEqual(appended.content[0], current.content[0]);
assert.notEqual(
  appended.content[1].props.content[0].props.id,
  current.content[0].props.content[0].props.id,
);
for (const mode of ["above", "below", "slot"]) {
  const result = lib.insertLibraryItem(
    current,
    section,
    mode,
    current.content[0].props.id,
    "content",
    nextId,
  );
  assert.equal(result.content.length, mode === "slot" ? 1 : 2);
}
assert.equal(
  lib.insertLibraryItem(
    current,
    section,
    "replace",
    undefined,
    undefined,
    nextId,
  ).content.length,
  1,
);
assert.throws(() =>
  lib.insertLibraryItem(
    current,
    section,
    "slot",
    current.content[0].props.id,
    "text",
    nextId,
  ),
);
assert.deepEqual(
  lib.deserializeLibrary(
    lib.serializeLibrary({ ...lib.emptyLibrary, items: [section] }),
  ).items[0],
  section,
);
assert.throws(() =>
  lib.deserializeLibrary(JSON.stringify({ ...lib.emptyLibrary, version: 2 })),
);
assert.throws(() =>
  lib.validateLibrary({ ...lib.emptyLibrary, items: [section, section] }),
);
const savedMode = process.env.NODE_ENV,
  originalFetch = globalThis.fetch;
process.env.NODE_ENV = "development";
globalThis.fetch = async () =>
  Response.json({ user: { id: "media-owner", role: "ADMIN" } });
try {
  const png = await sharp({
    create: { width: 64, height: 48, channels: 3, background: "#6366f1" },
  })
    .png()
    .toBuffer();
  const video = readFileSync(new URL("./fixtures/flower.mp4", import.meta.url));
  const image = await media.uploadLabMedia(
    "media-owner",
    png,
    "image/png",
    "../../unsafe.png",
  );
  assert.equal(image.mime, "image/webp");
  assert.equal(image.width, 64);
  assert(!image.name.includes("/"));
  const movie = await media.uploadLabMedia(
    "media-owner",
    video,
    "video/mp4",
    "flower.mp4",
  );
  assert.equal(movie.kind, "video");
  assert(movie.width > 0);
  assert.equal(media.readLabMedia("other", image.id), null);
  const before = media.listLabMedia("media-owner").length;
  await assert.rejects(() =>
    media.uploadLabMedia("media-owner", png, "image/png", "fail.png", () => {
      throw new Error("Persistence failure");
    }),
  );
  assert.equal(media.listLabMedia("media-owner").length, before);
  for (const [body, mime] of [
    [Buffer.from("<svg onload=alert(1)>"), "image/png"],
    [png, "image/jpeg"],
    [Buffer.alloc(media.mediaLimit + 1), "video/mp4"],
    [video.subarray(0, 100), "video/mp4"],
    [
      await sharp({
        create: { width: 10, height: 10, channels: 3, background: "red" },
      })
        .png()
        .toBuffer(),
      "image/png",
    ],
  ])
    await assert.rejects(() => media.prepareLabMedia(body, mime));
  media.updateLabMedia("media-owner", image.id, {
    alt: "Purple sample",
    caption: "DS Mart editorial image",
  });
  assert.throws(() =>
    media.updateLabMedia("other", image.id, { alt: "", caption: "" }),
  );
  const make = (type) => ({
    root: { props: {} },
    content: [
      {
        type,
        props: {
          ...structuredClone(
            (type === "ThemeLogo" ? themeConfig : labConfig).components[type]
              .defaultProps,
          ),
          id: "selected-media",
        },
      },
    ],
  });
  const meta = media.readLabMedia("media-owner", image.id).meta;
  for (const [type, fields] of [
    ["Image", ["caption"]],
    ["Video", ["caption"]],
    ["Testimonial", ["avatarAlt"]],
    ["YouTubeEmbed", ["poster"]],
    ["VimeoEmbed", ["poster"]],
    ["ThemeLogo", ["logoSrc", "logoAlt"]],
  ]) {
    const legacy = make(type);
    for (const field of fields) delete legacy.content[0].props[field];
    load("document").validateDocument(
      legacy,
      type === "ThemeLogo" ? themeConfig : labConfig,
    );
    for (const field of fields) {
      const invalid = structuredClone(legacy);
      invalid.content[0].props[field] = 42;
      assert.throws(() =>
        load("document").validateDocument(
          invalid,
          type === "ThemeLogo" ? themeConfig : labConfig,
        ),
      );
    }
  }
  assert.throws(() =>
    applyMedia(
      make("Image"),
      "selected-media",
      { ...meta, url: "javascript:alert(1)" },
      "image",
    ),
  );
  assert.throws(() =>
    applyMedia(make("Heading"), "selected-media", meta, "image"),
  );
  for (const [type, target] of [
    ["Image", "image"],
    ["ImageCaption", "image"],
    ["ImageGallery", "gallery"],
    ["Testimonial", "avatar"],
    ["Video", "poster"],
    ["YouTubeEmbed", "poster"],
    ["VimeoEmbed", "poster"],
    ["ThemeLogo", "logo"],
  ])
    assert.doesNotThrow(() =>
      applyMedia(
        make(type),
        "selected-media",
        meta,
        target,
        type === "ThemeLogo" ? themeConfig : labConfig,
      ),
    );
  assert.equal(
    applyMedia(make("Video"), "selected-media", movie, "video").content[0].props
      .src,
    movie.url,
  );
  const headers = {
    origin: "http://localhost",
    host: "localhost",
    "x-commerce-admin": "1",
    cookie: "commerce_admin_session=fixture",
    "content-type": "image/png",
  };
  const req = (h = headers, body = png) =>
    new Request("http://localhost/api/v1/builder-lab/media", {
      method: "POST",
      headers: h,
      body,
    });
  assert.equal((await routes.POST(req())).status, 201);
  assert.equal(
    (await routes.POST(req({ ...headers, origin: "https://evil.invalid" })))
      .status,
    403,
  );
  assert.equal(
    (await routes.POST(req({ ...headers, cookie: "" }))).status,
    401,
  );
  assert.equal(
    (await routes.POST(req(headers, Buffer.from("MZ executable")))).status,
    400,
  );
  const list = await routes.GET(
    new Request("http://localhost/api/v1/builder-lab/media?q=Purple&page=1", {
      headers,
    }),
  );
  assert.equal((await list.json()).total, 1);
  const range = await itemRoute.GET(
    new Request(`http://localhost${movie.url}`, {
      headers: { ...headers, range: "bytes=0-99" },
    }),
    { params: Promise.resolve({ id: movie.id + ".mp4" }) },
  );
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 100);
  for (let n = 0; n < 9; n++)
    await media.uploadLabMedia(
      "pagination-owner",
      png,
      "image/png",
      `item-${n}.png`,
    );
  globalThis.fetch = async () =>
    Response.json({ user: { id: "pagination-owner", role: "ADMIN" } });
  const pageTwo = await routes.GET(
    new Request("http://localhost/api/v1/builder-lab/media?page=2", {
      headers,
    }),
  );
  assert.equal((await pageTwo.json()).items.length, 1);
  globalThis.fetch = async () =>
    Response.json({ user: { id: "pagination-owner", role: "STAFF" } });
  assert.equal(
    (await routes.GET(new Request("http://localhost", { headers }))).status,
    403,
  );
  globalThis.fetch = async () => {
    throw new Error("API offline");
  };
  assert.equal(
    (await routes.GET(new Request("http://localhost", { headers }))).status,
    503,
  );
  process.env.NODE_ENV = "production";
  assert.equal(
    (await routes.GET(new Request("http://localhost", { headers }))).status,
    404,
  );
  assert.equal((await routes.POST(req())).status, 404);
} finally {
  globalThis.fetch = originalFetch;
  if (savedMode === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = savedMode;
}
console.log(
  "PASS: 17 starter templates, validated library, nested insertion/IDs/content preservation, media decoding/MP4/limits/cleanup, metadata, widget integration and authenticated isolated routes.",
);
