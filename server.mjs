// Minimal static server for Hostinger's Node.js runtime.
//
// The app itself is a static SPA built into dist/client (index.html + assets).
// Hostinger's "Deployments" feature only offers Node.js / Bun runtimes, so this
// file serves the built files over HTTP with SPA fallback and sensible caching.
//
// Usage: node server.mjs   (PORT is provided by Hostinger)

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "dist", "client");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".map": "application/json; charset=utf-8",
};

function cacheControl(pathname) {
  if (pathname === "/" || pathname === "/index.html") {
    return "no-cache, no-store, must-revalidate";
  }
  // Vite emits content-hashed filenames under /assets, safe to cache forever.
  if (pathname.startsWith("/assets/")) {
    return "public, max-age=31536000, immutable";
  }
  return "public, max-age=3600";
}

async function sendFile(res, filePath, pathname, method) {
  const body = await readFile(filePath);
  res.writeHead(200, {
    "content-type": TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream",
    "cache-control": cacheControl(pathname),
    "content-length": body.length,
    "x-content-type-options": "nosniff",
  });
  if (method === "HEAD") res.end();
  else res.end(body);
}

const server = createServer(async (req, res) => {
  const method = req.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { allow: "GET, HEAD" });
    res.end("Method Not Allowed");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent((req.url ?? "/").split("?")[0]);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }

  // Resolve inside ROOT only (block path traversal).
  const relative = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const candidate = resolve(ROOT, "." + (relative.startsWith("/") ? relative : `/${relative}`));

  try {
    const info = await stat(candidate);
    if (info.isFile()) {
      await sendFile(res, candidate, pathname, method);
      return;
    }
    if (info.isDirectory()) {
      const index = join(candidate, "index.html");
      const indexInfo = await stat(index).catch(() => null);
      if (indexInfo?.isFile()) {
        await sendFile(res, index, pathname, method);
        return;
      }
    }
  } catch {
    // fall through to SPA fallback
  }

  // SPA fallback: unknown route -> index.html.
  const shell = join(ROOT, "index.html");
  try {
    await sendFile(res, shell, "/index.html", method);
  } catch {
    res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
    res.end("Build output not found. Run `npm run build` first.");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[enamel] serving ${ROOT} on http://${HOST}:${PORT}`);
});
