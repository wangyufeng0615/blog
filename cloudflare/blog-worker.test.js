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

test("main site favicon is a valid non-empty ICO file", () => {
  const bytes = fs.readFileSync(path.join(root, "public/favicon.ico"));
  assert.ok(bytes.length > 64, "public/favicon.ico is too small");
  assert.equal(bytes[0], 0x00);
  assert.equal(bytes[1], 0x00);
  assert.equal(bytes[2], 0x01);
  assert.equal(bytes[3], 0x00);
});

test("blog-worker 301-redirects legacy /storage-trend paths to cun.wangyufeng.org", async () => {
  const ASSETS = makeAssets({});
  const cases = [
    ["https://wangyufeng.org/storage-trend", "https://cun.wangyufeng.org/"],
    ["https://wangyufeng.org/storage-trend/", "https://cun.wangyufeng.org/"],
    ["https://wangyufeng.org/storage-trend/index.html", "https://cun.wangyufeng.org/"],
    ["https://wangyufeng.org/storage-trend/latest.json", "https://cun.wangyufeng.org/latest.json"],
    ["https://wangyufeng.org/storage-trend/index.md", "https://cun.wangyufeng.org/index.md"],
    ["https://wangyufeng.org/storage-trend/llms.txt?v=1", "https://cun.wangyufeng.org/llms.txt?v=1"],
  ];
  for (const [from, to] of cases) {
    const res = await blogWorker.fetch(new Request(from), { ASSETS });
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get("Location"), to, from);
  }

  const catalogRes = await blogWorker.fetch(new Request("https://wangyufeng.org/.well-known/api-catalog"), { ASSETS });
  assert.equal(catalogRes.status, 200);
  const catalog = await catalogRes.text();
  assert.ok(catalog.includes("https://cun.wangyufeng.org/latest.json"));
  assert.ok(!catalog.includes("/storage-trend/latest.json"));
});

test("blog-worker adds X-Robots-Tag noindex on direct origin-blog requests but not proxied SG Caddy requests", async () => {
  const ASSETS = makeAssets({
    "/index.html": { body: "<html><body>home</body></html>", contentType: "text/html; charset=utf-8" },
  });

  const directOrigin = await blogWorker.fetch(new Request("https://origin-blog.wangyufeng.org/"), { ASSETS });
  assert.equal(directOrigin.status, 200);
  assert.equal(directOrigin.headers.get("X-Robots-Tag"), "noindex");

  const proxiedOrigin = await blogWorker.fetch(
    new Request("https://origin-blog.wangyufeng.org/", { headers: { "X-Blog-Proxy": "sg-caddy" } }),
    { ASSETS }
  );
  assert.equal(proxiedOrigin.status, 200);
  assert.equal(proxiedOrigin.headers.get("X-Robots-Tag"), null);
});
