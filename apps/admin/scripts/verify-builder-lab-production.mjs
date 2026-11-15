import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const next = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next"),
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    windowsHide: true,
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_DIST_DIR: ".next-builder-lab-build",
      BUILDER_LAB_REACT_COMPILER: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let output = "";
for (const stream of [next.stdout, next.stderr])
  stream.on("data", (bytes) => {
    output += bytes;
  });
try {
  let response;
  for (let i = 0; i < 60; i++) {
    try {
      response = await fetch(`${origin}/cms/builder-lab`, {
        signal: AbortSignal.timeout(5000),
      });
      break;
    } catch {}
    if (next.exitCode !== null) throw new Error(output);
    await delay(250);
  }
  assert(response, output);
  assert.equal(
    response.status,
    404,
    "editor route is unavailable in production",
  );
  assert(!(await response.text()).includes("Save test document"));
  assert.equal(
    (await fetch(`${origin}/api/v1/builder-lab/render`, { method: "POST" }))
      .status,
    404,
  );
  assert.equal(
    (await fetch(`${origin}/api/v1/builder-lab/preview/test-token`)).status,
    404,
  );
  assert.equal((await fetch(`${origin}/cms/builder-lab/theme`)).status, 404);
  assert.equal(
    (
      await fetch(`${origin}/api/v1/builder-lab/theme-render`, {
        method: "POST",
      })
    ).status,
    404,
  );
  assert.equal((await fetch(`${origin}/cms/builder-lab/design`)).status, 404);
  assert.equal((await fetch(`${origin}/api/v1/builder-lab/media`)).status, 404);
  assert.equal(
    (await fetch(`${origin}/api/v1/builder-lab/media`, { method: "POST" }))
      .status,
    404,
  );
  assert.equal(
    (await fetch(`${origin}/api/v1/builder-lab/media/test.webp`)).status,
    404,
  );
  assert.equal(
    (
      await fetch(`${origin}/api/v1/builder-lab/design-render`, {
        method: "POST",
      })
    ).status,
    404,
  );
  console.log(
    "PASS: production editor, Theme Builder, Design System, render APIs and native server preview all return 404.",
  );
} finally {
  next.kill();
}
