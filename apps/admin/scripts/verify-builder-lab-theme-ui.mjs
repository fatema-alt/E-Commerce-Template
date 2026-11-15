import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToString } from "react-dom/server";
import { Render } from "@puckeditor/core";
import { chromium } from "playwright";
import { load } from "./builder-lab-fixtures.mjs";
import { verifyThemeBuilder } from "./verify-builder-lab-theme-browser.mjs";
const require = createRequire(import.meta.url);
const root = new URL("../../../node_modules/.pnpm/", import.meta.url);
const installed = readdirSync(root).find((name) => name.startsWith("esbuild@"));
if (!installed)
  throw new Error(
    "The supplementary test needs the repository's already-installed esbuild; it does not install packages.",
  );
const { build } = require(
  fileURLToPath(new URL(`${installed}/node_modules/esbuild/lib/main.js`, root)),
);
const app = fileURLToPath(new URL("../", import.meta.url));
const bundle = await build({
  absWorkingDir: app,
  stdin: {
    contents: `import React from "react";import {createRoot,hydrateRoot} from "react-dom/client";import {Render} from "@puckeditor/core";import {ThemeBuilderLab} from "./src/components/builder-lab/theme-manager";import {themeConfig} from "./src/components/builder-lab/theme-config";const preview=window.__THEME_PREVIEW;const root=document.getElementById("root");if(preview)hydrateRoot(root,<Render config={themeConfig} data={preview.document} metadata={{themeContext:preview.context}}/>);else createRoot(root).render(<ThemeBuilderLab/>);`,
    resolveDir: app,
    loader: "tsx",
  },
  bundle: true,
  write: false,
  outdir: ".next-builder-lab/standalone",
  entryNames: "theme-test",
  format: "iife",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"development"' },
  plugins: [
    {
      name: "fixture-auth",
      setup(b) {
        b.onResolve({ filter: /^@\/lib\/auth-context$/ }, () => ({
          path: "fixture-auth",
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: `import {useEffect,useState} from "react";export function useAdminAuth(){const [auth,setAuth]=useState({user:null,loading:true});useEffect(()=>{fetch("/api/v1/auth/me",{credentials:"include"}).then(r=>r.json()).then(data=>setAuth({user:data.user||null,loading:false}));},[]);return auth;}`,
          loader: "js",
          resolveDir: app,
        }));
      },
    },
  ],
});
const files = new Map(
  bundle.outputFiles.map((file) => [
    file.path.split(/[\\/]/).at(-1),
    file.contents,
  ]),
);
const theme = load("theme-document"),
  { themeConfig } = load("theme-config");
const previews = new Map();
let seq = 0;
const html = (markup = "", preview = null) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/theme-test.css"><style>html,body,#root{margin:0;height:100%}</style></head><body><div id="root">${markup}</div>${preview ? `<script>window.__THEME_PREVIEW=${JSON.stringify(preview).replaceAll("<", "\\u003c")}</script>` : ""}<script src="/theme-test.js"></script></body></html>`;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const cookie = req.headers.cookie || "",
    user = cookie.includes("commerce_admin_session=admin")
      ? {
          id: cookie.includes("admin-other") ? "lab-other" : "lab-fixture",
          role: "ADMIN",
        }
      : null;
  if (req.url === "/api/v1/auth/me") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ user }));
    return;
  }
  if (req.url === "/api/v1/builder-lab/theme-render") {
    try {
      assert(user);
      assert.equal(req.headers["x-commerce-admin"], "1");
      let text = "";
      for await (const bytes of req) {
        text += bytes;
        if (text.length > 1001000) throw new Error("Too large");
      }
      const payload = theme.validateThemePreview(JSON.parse(text));
      const token = String(++seq);
      previews.set(token, { owner: user.id, payload });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ path: `/api/v1/builder-lab/preview/${token}` }));
    } catch {
      res.statusCode = 400;
      res.end("{}");
    }
    return;
  }
  if (req.url?.startsWith("/api/v1/builder-lab/preview/")) {
    const saved = previews.get(req.url.split("/").at(-1));
    if (!user || saved?.owner !== user.id) {
      res.statusCode = 404;
      res.end();
      return;
    }
    const { workspace, activeId, context } = saved.payload,
      document = theme.composeThemeDocument(workspace, activeId, context);
    res.setHeader("Content-Type", "text/html");
    res.end(
      html(
        renderToString(
          React.createElement(Render, {
            config: themeConfig,
            data: document,
            metadata: { themeContext: context },
          }),
        ),
        { document, context },
      ),
    );
    return;
  }
  const file = files.get(req.url?.slice(1));
  if (file) {
    res.setHeader(
      "Content-Type",
      req.url.endsWith(".css") ? "text/css" : "text/javascript",
    );
    res.end(file);
    return;
  }
  if (req.url === "/globe.svg") {
    res.setHeader("Content-Type", "image/svg+xml");
    res.end(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#eef2ff"/></svg>',
    );
    return;
  }
  res.setHeader("Content-Type", "text/html");
  res.end(html());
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
    viewport: { width: 1920, height: 1080 },
  });
  await context.addCookies([
    {
      name: "commerce_admin_session",
      value: "admin",
      domain: "127.0.0.1",
      path: "/api/v1",
    },
  ]);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error("[UI error]", error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error")
      console.error("[UI console]", message.text());
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin + "/cms/builder-lab/theme");
  await page
    .getByRole("heading", { name: "DS Mart Theme Builder", exact: true })
    .waitFor();
  await verifyThemeBuilder(page, context, origin, { nativeNext: false });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: supplementary actual Theme Manager/Puck UI and shared React SSR hydration. Authentication is a fixture adapter; this does not replace native Next/production-route checks.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
