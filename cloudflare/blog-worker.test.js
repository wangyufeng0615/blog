import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import blogWorker from "./blog-worker.js";
import agentEdgeWorker from "./agent-edge.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeAssets(files) {
  return {
    async fetch(req) {
      const url = new URL(req.url);
      const entry = files[url.pathname];
      if (!entry) return new Response("Not Found", { status: 404 });
      return new Response(req.method === "HEAD" ? null : entry.body, {
        status: 200,
        headers: { "Content-Type": entry.contentType },
      });
    },
  };
}

test("blog-worker omits alternate markdown Link when .md asset is absent (e.g. /posts/20260622/)", async () => {
  const ASSETS = makeAssets({
    "/posts/20260622/index.html": { body: "<html><body>custom post</body></html>", contentType: "text/html; charset=utf-8" },
  });

  const res = await blogWorker.fetch(new Request("https://wangyufeng.org/posts/20260622/"), { ASSETS });
  assert.equal(res.status, 200);
  const link = res.headers.get("Link") || "";
  assert.ok(link.includes("</llms.txt>; rel=\"describedby\""), link);
  assert.ok(!link.includes("/posts/20260622.md"), `dead alternate Link must be omitted: ${link}`);
});

test("blog-worker emits alternate markdown Link when .md asset exists", async () => {
  const ASSETS = makeAssets({
    "/posts/20260101.html": { body: "<html><body>article</body></html>", contentType: "text/html; charset=utf-8" },
    "/posts/20260101.md": { body: "# Article", contentType: "text/markdown; charset=utf-8" },
  });

  const res = await blogWorker.fetch(new Request("https://wangyufeng.org/posts/20260101.html"), { ASSETS });
  assert.equal(res.status, 200);
  const link = res.headers.get("Link") || "";
  assert.ok(link.includes("</posts/20260101.md>; rel=\"alternate\"; type=\"text/markdown\""), link);
});

test("agent-edge only emits alternate markdown Link when HEAD probe succeeds", async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const req = input instanceof Request ? input : new Request(input);
      const url = new URL(req.url);
      if (url.pathname === "/posts/20260622/") {
        return new Response("<html><body>custom</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      if (url.pathname === "/posts/20260622.md") {
        return new Response(null, { status: 404 });
      }
      if (url.pathname === "/posts/20260101.html") {
        return new Response("<html><body>post</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      if (url.pathname === "/posts/20260101.md") {
        return new Response(null, { status: 200, headers: { "Content-Type": "text/markdown" } });
      }
      return new Response("Not Found", { status: 404 });
    };

    const missingRes = await agentEdgeWorker.fetch(new Request("https://wangyufeng.org/posts/20260622/"));
    assert.equal(missingRes.status, 200);
    assert.ok(!(missingRes.headers.get("Link") || "").includes("/posts/20260622.md"));

    const presentRes = await agentEdgeWorker.fetch(new Request("https://wangyufeng.org/posts/20260101.html"));
    assert.equal(presentRes.status, 200);
    assert.ok((presentRes.headers.get("Link") || "").includes("</posts/20260101.md>; rel=\"alternate\"; type=\"text/markdown\""));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("main site and storage-trend favicons are valid non-empty ICO files", () => {
  for (const rel of ["public/favicon.ico", "public/storage-trend/favicon.ico"]) {
    const bytes = fs.readFileSync(path.join(root, rel));
    assert.ok(bytes.length > 64, `${rel} is too small`);
    assert.equal(bytes[0], 0x00);
    assert.equal(bytes[1], 0x00);
    assert.equal(bytes[2], 0x01);
    assert.equal(bytes[3], 0x00);
  }
});
