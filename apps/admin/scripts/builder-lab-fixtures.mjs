// Trusted repository source loader for isolated Node/browser regression fixtures.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
const require = createRequire(import.meta.url);
const cache = new Map();
export function load(name) {
  if (cache.has(name)) return cache.get(name);
  const extension = [
    "config",
    "elements",
    "interactive",
    "theme-config",
    "design-rendering",
    "design-samples",
    "renderer",
  ].includes(name)
    ? "tsx"
    : "ts";
  const shared = ["config", "elements", "foundation", "design-tokens", "design-rendering", "interactive", "renderer"].includes(name);
  const path = shared ? `../../../packages/visual-renderer/src/${name}.${extension}` :
    name === "puck-adapter"
      ? "../src/components/visual-builder/puck-adapter.ts"
      : name === "media-server"
        ? "../src/lib/builder-lab-media.ts"
        : name === "media-auth"
          ? "../src/lib/builder-lab-media-auth.ts"
          : name === "media-route"
            ? "../src/app/api/v1/builder-lab/media/route.ts"
            : name === "media-item-route"
              ? "../src/app/api/v1/builder-lab/media/[id]/route.ts"
              : name === "server"
                ? "../src/lib/builder-lab-server.ts"
                : name === "design-route"
                  ? "../src/app/api/v1/builder-lab/design-render/route.ts"
                  : name === "theme-route"
                    ? "../src/app/api/v1/builder-lab/theme-render/route.ts"
                    : name === "route"
                      ? "../src/app/api/v1/builder-lab/render/route.ts"
                      : `../src/components/builder-lab/${name}.${extension}`;
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    fileName: `${name}.${extension}`,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "exports", "module", code)(
    (id) =>
      id.startsWith("@/components/builder-lab/")
        ? load(id.slice("@/components/builder-lab/".length))
        : id === "@/lib/builder-lab-media"
          ? load("media-server")
          : id === "@/lib/builder-lab-media-auth"
            ? load("media-auth")
            : id === "./builder-lab-server"
              ? load("server")
              : id === "@/lib/builder-lab-server"
                ? load("server")
                : id.startsWith("./")
                  ? load(id.slice(2))
                  : require(id),
    loaded.exports,
    loaded,
  );
  cache.set(name, loaded.exports);
  return loaded.exports;
}
