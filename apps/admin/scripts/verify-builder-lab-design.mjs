import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Render } from "@puckeditor/core/rsc";
import { load } from "./builder-lab-fixtures.mjs";
const model = load("design-tokens"),
  rendering = load("design-rendering"),
  { labConfig } = load("config"),
  page = load("document"),
  theme = load("theme-document"),
  { themeConfig } = load("theme-config"),
  preview = load("design-preview");
const fresh = () => structuredClone(model.defaultDesign);
assert.deepEqual(
  model.deserializeDesign(model.serializeDesign(fresh())),
  model.defaultDesign,
);
assert.notEqual(model.designStorageKey, page.storageKey);
assert.notEqual(model.designStorageKey, theme.themeStorageKey);
for (const mutate of [
  (t) => (t.colors.primary = "red"),
  (t) => (t.colors.primary = "url(javascript:alert(1))"),
  (t) => (t.extra = 1),
  (t) => delete t.forms.height,
  (t) => (t.fonts.primary = "https://fonts.invalid/font"),
  (t) => (t.typography.h1.font = "unsafe"),
  (t) => (t.typography.h1.desktop.size = NaN),
  (t) => (t.typography.h1.mobile.letterSpacing = 100),
  (t) => (t.typography.h1.weight = 450),
  (t) => (t.typography.body.transform = "url(x)"),
  (t) => (t.layout.mobile.narrow = 1900),
  (t) => (t.layout.desktop.space2 = 0),
  (t) => (t.responsive.mobile = 900),
  (t) => (t.buttons.primary.color = "missing"),
  (t) => (t.cards.content.shadow = "custom"),
  (t) => (t.forms.focusWidth = 0),
  (t) => (t.borders.radius = 200),
  (t) => (t.custom.primary = "#000000"),
  (t) => (t.custom["bad name"] = "#000000"),
  (t) => {
    for (let i = 0; i < 13; i++) t.custom[`custom-${i}`] = "#000000";
  },
]) {
  const t = fresh();
  mutate(t);
  assert.throws(() => model.validateDesign(t));
}
assert.throws(() => model.deserializeDesign(" ".repeat(30001)));
assert.throws(() =>
  model.deserializeDesign(
    JSON.stringify({
      format: "ds-mart-design-system",
      version: 2,
      tokens: fresh(),
    }),
  ),
);
const tokens = fresh();
tokens.colors.primary = "#e11d48";
tokens.custom.brand = "#123456";
tokens.buttons.primary.background = "brand";
tokens.typography.h1.mobile.size = 31;
tokens.layout.mobile.sectionPadding = 19;
model.validateDesign(tokens);
const bindings = {
  designMode: "global",
  designColor: "auto",
  designBackground: "auto",
  designTypography: "auto",
  designSpacing: "global",
  designBorder: "global",
  designVariant: "auto",
};
for (const type of Object.keys(labConfig.components)) {
  const data = {
    root: { props: {} },
    content: [
      {
        type,
        props: {
          ...structuredClone(labConfig.components[type].defaultProps),
          id: `design-${type}`,
          ...bindings,
        },
      },
    ],
  };
  assert.deepEqual(
    page.deserializeDocument(page.serializeDocument(data)),
    data,
    `${type}: bound document round trip`,
  );
  const html = renderToStaticMarkup(
    React.createElement(Render, {
      config: labConfig,
      data,
      metadata: { designSystem: model.serializeDesign(tokens) },
    }),
  );
  assert(
    html.includes(`[data-lab-id="design-${type}"]`),
    `${type}: shared token rules`,
  );
}
assert.equal(
  rendering.designElementCss(
    "Heading",
    { id: "legacy", color: "#123456" },
    tokens,
  ),
  "",
);
assert.equal(
  rendering.designElementCss(
    "Heading",
    { id: "legacy", ...bindings, designMode: "local" },
    tokens,
  ),
  "",
);
const local = rendering.designElementCss(
  "Heading",
  {
    id: "overrides",
    ...bindings,
    designColor: "local",
    designBackground: "local",
    designTypography: "local",
    designSpacing: "local",
    designBorder: "local",
  },
  tokens,
);
assert(
  !local.includes("color:") &&
    !local.includes("font-size:") &&
    !local.includes("padding:"),
  "local groups never overwritten",
);
assert(
  rendering
    .designElementCss(
      "Heading",
      { id: "inherit", designMode: "inherit" },
      tokens,
    )
    .includes("font-size:inherit"),
);
const heading = rendering.designElementCss(
  "Heading",
  { id: "heading", level: "h1", ...bindings },
  tokens,
);
assert(heading.includes("font-size:31px"));
assert(heading.includes("@media(max-width:640px)"));
assert(
  rendering
    .designElementCss("Section", { id: "section", ...bindings }, tokens)
    .includes("padding:19px"),
);
assert(
  rendering
    .designElementCss(
      "Paragraph",
      { id: "copy", ...bindings, designColor: "brand" },
      tokens,
    )
    .includes("color:#123456"),
);
for (const variant of ["primary", "secondary", "outline", "text"]) {
  const css = rendering.designElementCss(
    "Button",
    { id: `b-${variant}`, ...bindings, designVariant: variant },
    tokens,
  );
  assert(css.includes("border-radius:8px"));
}
for (const variant of ["product", "content"]) {
  const css = rendering.designElementCss(
    "FeatureCard",
    { id: `c-${variant}`, ...bindings, designVariant: variant },
    tokens,
  );
  assert(css.includes("padding:24px"));
  assert(css.includes("img{border-radius:8px"));
}
const scope = rendering.designScopeCss(tokens);
for (const width of ["container", "narrow", "wide"])
  assert(
    rendering
      .designElementCss(
        "Heading",
        { id: "width", ...bindings, designWidth: width },
        tokens,
      )
      .includes(`max-width:${tokens.layout.desktop[width]}px`),
  );
for (const type of ["Button", "FeatureCard"])
  assert(
    rendering
      .designElementCss(
        type,
        { id: "spacing", ...bindings, designSpacing: "space5" },
        tokens,
      )
      .includes("padding:32px!important"),
  );
assert(
  !/max-width:\d+px!important/.test(
    rendering.designElementCss(
      "Container",
      { id: "width-local", ...bindings, designWidth: "local" },
      tokens,
    ),
  ),
);
assert(scope.includes("min-height:44px"));
assert(scope.includes("outline:2px solid #e11d48"));
assert(!scope.includes("@import"));
let seq = 0;
const template = theme.createTemplate(
  "custom",
  "Design fixture",
  () => `design-${++seq}`,
);
template.conditions = [{ scope: "custom", target: "" }];
template.document.content[0].props.designMode = "global";
const workspace = { ...theme.emptyTheme, templates: [template] };
assert(
  renderToStaticMarkup(
    React.createElement(Render, {
      config: themeConfig,
      data: template.document,
      metadata: { designSystem: model.serializeDesign(tokens) },
    }),
  ).includes('data-design-active="true"'),
);
assert.deepEqual(
  theme.deserializeThemeWorkspace(theme.serializeThemeWorkspace(workspace)),
  workspace,
);
const pageContent = page.serializeDocument(page.initialDocument),
  themeContent = theme.serializeThemePreview({
    workspace,
    activeId: template.id,
    context: "custom",
  });
for (const [kind, content] of [
  ["samples", ""],
  ["page", pageContent],
  ["theme", themeContent],
]) {
  const request = {
    format: "ds-mart-design-preview",
    version: 1,
    kind,
    tokens,
    content,
  };
  assert.deepEqual(
    preview.deserializeDesignPreview(JSON.stringify(request)),
    request,
  );
}
assert.throws(() =>
  preview.validateDesignPreview({
    format: "ds-mart-design-preview",
    version: 1,
    kind: "samples",
    tokens,
    content: "script",
  }),
);
const previous = process.env.NODE_ENV,
  fetch = globalThis.fetch;
try {
  const { POST } = load("design-route");
  const request = {
    format: "ds-mart-design-preview",
    version: 1,
    kind: "samples",
    tokens,
    content: "",
  };
  const headers = {
    host: "localhost",
    origin: "http://localhost",
    "x-commerce-admin": "1",
    cookie: "commerce_admin_session=fixture",
  };
  const req = (h = headers, body = JSON.stringify(request)) =>
    new Request("http://localhost/api/v1/builder-lab/design-render", {
      method: "POST",
      headers: h,
      body,
    });
  process.env.NODE_ENV = "production";
  assert.equal((await POST(req())).status, 404);
  process.env.NODE_ENV = "development";
  assert.equal(
    (await POST(req({ ...headers, origin: "https://evil.invalid" }))).status,
    403,
  );
  assert.equal((await POST(req({ ...headers, cookie: "" }))).status, 401);
  globalThis.fetch = async () =>
    Response.json({ user: { id: "design-owner", role: "STAFF" } });
  assert.equal((await POST(req())).status, 403);
  globalThis.fetch = async () =>
    Response.json({ user: { id: "design-owner", role: "ADMIN" } });
  assert.equal((await POST(req(headers, "{"))).status, 400);
  const response = await POST(req());
  assert.equal(response.status, 200);
  const token = (await response.json()).path.split("/").at(-1);
  assert.equal(load("server").readLabPreview(token, "other"), null);
  assert.deepEqual(
    preview.deserializeDesignPreview(
      load("server").readLabPreview(token, "design-owner"),
    ),
    request,
  );
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  assert.equal((await POST(req())).status, 503);
} finally {
  globalThis.fetch = fetch;
  if (previous === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previous;
}
console.log(
  "PASS: Global Design System strict tokens, responsive styles, local/inherited/global bindings on all 35 widgets, theme/page compatibility, separate namespace and authenticated design preview.",
);
