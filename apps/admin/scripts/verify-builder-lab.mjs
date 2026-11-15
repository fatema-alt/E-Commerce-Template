import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Render } from "@puckeditor/core/rsc";

import { load } from "./builder-lab-fixtures.mjs";
const { labConfig } = load("config");
const { extendedComponents } = load("elements");
const { embedUrl, safeVideoUrl, safeLabUrl } = load("foundation");
const { matchesWidget } = load("catalog");
assert.equal(Object.keys(labConfig.components).length, 35);
assert.equal(Object.keys(extendedComponents).length, 25);
const categorized = Object.values(labConfig.categories).flatMap(
  (category) => category.components ?? [],
);
assert.equal(
  categorized.length,
  new Set(categorized).size,
  "widgets have one clear category",
);
assert.deepEqual(
  [...categorized].sort(),
  Object.keys(labConfig.components).sort(),
  "every registered widget is discoverable",
);
assert(matchesWidget("RichText", "Rich Text", "markdown"));
assert(matchesWidget("Counter", "Counter", "statistic"));
const {
  initialDocument,
  validateDocument,
  serializeDocument,
  deserializeDocument,
} = load("document");
const saved = serializeDocument(initialDocument);
assert.deepEqual(deserializeDocument(saved), initialDocument);
const rendered = renderToStaticMarkup(
  React.createElement(Render, {
    config: labConfig,
    data: deserializeDocument(saved),
  }),
);
for (const value of [
  "section-demo",
  "container-demo",
  "columns-demo",
  "heading-demo",
  "paragraph-demo",
  "image-demo",
  "button-demo",
  "Your storefront. Your canvas.",
  "@media(max-width:640px)",
])
  assert(rendered.includes(value), value);
for (const type of Object.keys(labConfig.components)) {
  const document = {
    root: { props: {} },
    content: [
      {
        type,
        props: {
          ...labConfig.components[type].defaultProps,
          id: `test-${type}`,
        },
      },
    ],
  };
  const html = renderToStaticMarkup(
    React.createElement(Render, {
      config: labConfig,
      data: validateDocument(document),
    }),
  );
  assert(html.includes(`data-lab-id="test-${type}"`), type);
  if (type === "Video")
    assert(
      html.includes('disableRemotePlayback=""'),
      "sandboxed video does not initialize remote presentation",
    );
  assert.deepEqual(
    deserializeDocument(serializeDocument(document)),
    document,
    `${type}: round trip`,
  );
  if (extendedComponents[type]) {
    const props = document.content[0].props;
    props.background = "#e0e7ff";
    props.padding = 27;
    for (const [key, field] of Object.entries(
      labConfig.components[type].fields,
    )) {
      if (
        [
          "text",
          "title",
          "label",
          "caption",
          "highlight",
          "attribution",
        ].includes(key) &&
        ["text", "textarea"].includes(field.type)
      )
        props[key] = `Edited ${type} ${key}`;
      if (field.type === "array") {
        props[key] = structuredClone(props[key]);
        for (const item of props[key]) {
          if ("text" in item) item.text = `Edited ${type} collection`;
          if ("body" in item) item.body = `Edited ${type} answer`;
        }
      }
      if (field.type === "slot")
        props[key] = [
          {
            type: "Heading",
            props: {
              ...labConfig.components.Heading.defaultProps,
              id: `child-${type}`,
              text: `Nested ${type}`,
            },
          },
        ];
    }
    const nested = {
      root: { props: {} },
      content: [
        {
          type: "Section",
          props: {
            ...labConfig.components.Section.defaultProps,
            id: `parent-${type}`,
            content: document.content,
          },
        },
      ],
    };
    const changed = renderToStaticMarkup(
      React.createElement(Render, {
        config: labConfig,
        data: deserializeDocument(serializeDocument(nested)),
      }),
    );
    assert(
      changed.includes("background:#e0e7ff") &&
        changed.includes("padding:27px"),
      `${type}: actual style output`,
    );
    for (const value of Object.values(props))
      if (typeof value === "string" && value.startsWith("Edited "))
        assert(changed.includes(value), `${type}: edited content`);
    for (const [key, field] of Object.entries(
      labConfig.components[type].fields,
    ))
      if (field.type === "array") {
        const empty = structuredClone(document);
        empty.content[0].props[key] = [];
        assert(
          renderToStaticMarkup(
            React.createElement(Render, {
              config: labConfig,
              data: validateDocument(empty),
            }),
          ).includes("Add an item in Content"),
          `${type}: empty collection`,
        );
      }
  }
}
assert.equal(
  embedUrl("https://youtu.be/aqz-KE-bpKQ", "youtube"),
  "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ",
);
assert.equal(
  embedUrl("https://player.vimeo.com/video/76979871", "vimeo"),
  "https://player.vimeo.com/video/76979871",
);
for (const url of [
  "javascript:alert(1)",
  "data:text/html,hi",
  "//evil.test/x",
  "https://user:password@example.test/a",
  "https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ",
  "https://vimeo.com/abc",
  "https://youtube.com/watch?v=bad",
]) {
  assert.equal(embedUrl(url, "youtube"), null);
  assert.equal(embedUrl(url, "vimeo"), null);
}
assert(!safeLabUrl("https://"));
assert(!safeVideoUrl("https://example.test/page.html"));
for (const [type, key, value] of [
  ["Video", "src", "https://example.test/page.html"],
  ["YouTubeEmbed", "url", "https://evil.test/embed/aqz-KE-bpKQ"],
  ["VimeoEmbed", "url", "https://vimeo.com/abc"],
  ["HighlightText", "highlightColor", "red;display:none"],
  ["Tabs", "initialTab", -1],
]) {
  const bad = {
    root: { props: {} },
    content: [
      {
        type,
        props: {
          ...labConfig.components[type].defaultProps,
          id: "bad",
          [key]: value,
        },
      },
    ],
  };
  assert.throws(() => validateDocument(bad), `${type}: invalid property`);
}
for (const mutate of [
  (p) => {
    p.items[0].src = "data:image/svg+xml,<svg/>";
  },
  (p) => {
    p.items[0].onclick = "alert(1)";
  },
  (p) => {
    p.items = Array.from({ length: 21 }, () => ({
      src: "/globe.svg",
      alt: "",
      caption: "",
    }));
  },
]) {
  const bad = {
    root: { props: {} },
    content: [
      {
        type: "ImageGallery",
        props: {
          ...structuredClone(labConfig.components.ImageGallery.defaultProps),
          id: "bad",
        },
      },
    ],
  };
  mutate(bad.content[0].props);
  assert.throws(() => validateDocument(bad));
}
const escaped = {
  root: { props: {} },
  content: [
    {
      type: "RichText",
      props: {
        ...labConfig.components.RichText.defaultProps,
        id: "escaped",
        text: "<script>alert(1)</script> **Safe bold** *Safe italic* `Safe code`",
      },
    },
  ],
};
const escapedHtml = renderToStaticMarkup(
  React.createElement(Render, {
    config: labConfig,
    data: validateDocument(escaped),
  }),
);
const unmatched = structuredClone(escaped);
unmatched.content[0].props.text = "*not closed";
assert(
  renderToStaticMarkup(
    React.createElement(Render, { config: labConfig, data: unmatched }),
  ).includes("*not closed"),
  "unmatched formatting remains literal text",
);
const invalidReviews = {
  root: { props: {} },
  content: [
    {
      type: "TestimonialGrid",
      props: {
        ...structuredClone(labConfig.components.TestimonialGrid.defaultProps),
        id: "bad-reviews",
      },
    },
  ],
};
invalidReviews.content[0].props.items[0].rating = 6;
assert.throws(
  () => validateDocument(invalidReviews),
  "collection properties remain bounded",
);
const excessiveRecords = {
  root: { props: {} },
  content: Array.from({ length: 21 }, (_, index) => ({
    type: "IconList",
    props: {
      ...labConfig.components.IconList.defaultProps,
      id: `records-${index}`,
      items: Array.from({ length: 20 }, () => ({ text: "Item" })),
    },
  })),
};
assert.throws(
  () => validateDocument(excessiveRecords),
  "aggregate collection record limit",
);
const tooMany = {
  root: { props: {} },
  content: Array.from({ length: 201 }, (_, index) => ({
    type: "Heading",
    props: {
      ...labConfig.components.Heading.defaultProps,
      id: `many-${index}`,
    },
  })),
};
assert.throws(() => validateDocument(tooMany), "component limit");
let deep = {
  type: "Heading",
  props: { ...labConfig.components.Heading.defaultProps, id: "deep-leaf" },
};
for (let index = 0; index < 14; index++)
  deep = {
    type: "AdvancedContainer",
    props: {
      ...labConfig.components.AdvancedContainer.defaultProps,
      id: `deep-${index}`,
      content: [deep],
    },
  };
assert.throws(
  () => validateDocument({ root: { props: {} }, content: [deep] }),
  "nesting depth",
);
const oversized = {
  root: { props: {} },
  content: Array.from({ length: 50 }, (_, index) => ({
    type: "Paragraph",
    props: {
      ...labConfig.components.Paragraph.defaultProps,
      id: `large-${index}`,
      text: "x".repeat(5000),
    },
  })),
};
assert.throws(
  () => serializeDocument(oversized),
  "save and restore share the size limit",
);
assert.throws(
  () =>
    validateDocument({
      root: { props: {} },
      content: [
        {
          type: "RichText",
          props: {
            ...labConfig.components.RichText.defaultProps,
            id: "invalid-nesting",
            content: [],
          },
        },
      ],
    }),
  "non-layout widgets reject nested content",
);
assert(
  escapedHtml.includes("&lt;script&gt;") &&
    escapedHtml.includes("<strong>Safe bold</strong>") &&
    escapedHtml.includes("<em>Safe italic</em>") &&
    escapedHtml.includes("<code>Safe code</code>"),
);
const changed = structuredClone(initialDocument);
const legacy = structuredClone(initialDocument);
const stripNewFields = (nodes) => {
  for (const node of nodes) {
    for (const key of ["alignment", "borderWidth", "shadow", "visibility"])
      delete node.props[key];
    for (const value of Object.values(node.props))
      if (Array.isArray(value)) stripNewFields(value);
  }
};
stripNewFields(legacy.content);
assert.deepEqual(
  deserializeDocument(serializeDocument(legacy)),
  legacy,
  "existing v1 documents remain readable",
);
changed.content[0].props.borderWidth = 3;
changed.content[0].props.shadow = "raised";
changed.content[0].props.visibility = "desktop";
const columns = changed.content[0].props.content[0].props.content[0];
columns.props.left[0].props.alignment = "center";
columns.props.left[0].props.text = "Changed text";
columns.props.left[0].props.color = "#ff0000";
const changedHtml = renderToStaticMarkup(
  React.createElement(Render, {
    config: labConfig,
    data: deserializeDocument(serializeDocument(changed)),
  }),
);
assert(
  changedHtml.includes("Changed text") && changedHtml.includes("color:#ff0000"),
);
for (const value of [
  "text-align:center",
  "border:3px solid",
  "box-shadow:0 12px 32px",
  'data-lab-visibility="desktop"',
])
  assert(changedHtml.includes(value), value);
const invalid = (mutate) => {
  const value = structuredClone(initialDocument);
  mutate(value);
  assert.throws(() => validateDocument(value));
};
invalid((d) => {
  d.content[0].type = "Script";
});
invalid((d) => {
  d.content[0].props.visibility = "sometimes";
});
invalid((d) => {
  d.content[0].props.borderWidth = 100;
});
invalid((d) => {
  d.content[0].props.onclick = "alert(1)";
});
invalid((d) => {
  d.content[0].props.color = "url(javascript:alert(1))";
});
invalid((d) => {
  d.content.push(structuredClone(d.content[0]));
});
invalid((d) => {
  d.content[0].props.content[0].props.content[0].props.right[0].props.src =
    "javascript:alert(1)";
});
assert.throws(() => deserializeDocument("{"));
assert.throws(() =>
  deserializeDocument(JSON.stringify({ version: 2, data: initialDocument })),
);
assert.throws(() => deserializeDocument("x".repeat(200001)));
const normalized = {
  ...structuredClone(initialDocument),
  root: { props: { id: "root" } },
  zones: {},
};
assert.deepEqual(
  deserializeDocument(serializeDocument(normalized)),
  normalized,
);
assert.throws(() =>
  validateDocument({ ...normalized, zones: { "root:default": [] } }),
);
const previousMode = process.env.NODE_ENV;
const originalFetch = globalThis.fetch;
try {
  const { POST } = load("route");
  const request = (headers = {}, body = saved) =>
    new Request("http://localhost/api/v1/builder-lab/render", {
      method: "POST",
      headers,
      body,
    });
  process.env.NODE_ENV = "production";
  assert.equal((await POST(request())).status, 404);
  process.env.NODE_ENV = "development";
  assert.equal((await POST(request())).status, 403);
  const headers = {
    host: "localhost",
    origin: "http://localhost",
    "x-commerce-admin": "1",
  };
  assert.equal((await POST(request(headers))).status, 401);
  headers.cookie = "commerce_admin_session=fixture";
  globalThis.fetch = async () =>
    Response.json({ user: { id: "owner", role: "STAFF" } });
  assert.equal((await POST(request(headers))).status, 403);
  globalThis.fetch = async () =>
    Response.json({ user: { id: "owner", role: "ADMIN" } });
  assert.equal(
    (await POST(request({ ...headers, origin: "https://other.test" }))).status,
    403,
  );
  assert.equal((await POST(request(headers, "{"))).status, 400);
  const response = await POST(request(headers));
  assert.equal(response.status, 200);
  const { path } = await response.json();
  const token = path.split("/").at(-1);
  const { readLabPreview } = load("server");
  assert.equal(readLabPreview(token, "other-owner"), null);
  assert.deepEqual(
    deserializeDocument(readLabPreview(token, "owner")),
    initialDocument,
  );
} finally {
  globalThis.fetch = originalFetch;
  if (previousMode === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousMode;
}
console.log(
  "PASS: 35 elements (25 new), nested slots, shared server renderer, text/styles, serialization, stable IDs, bounded validation, unsafe input rejection, production gate, session/role/CSRF checks and owner-bound previews.",
);

await import("./verify-builder-lab-theme.mjs");
await import("./verify-builder-lab-design.mjs");
await import("./verify-builder-lab-library.mjs");
await import("./verify-visual-document.mjs");
await import("./verify-visual-editor.mjs");
await import("./verify-visual-renderer.mjs");
