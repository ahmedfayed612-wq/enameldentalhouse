// Post-build step for static hosting (Hostinger / any Apache/LiteSpeed host).
//
// TanStack Start's built-in prerender starts an HTTP server and crawls it, which
// fails on build environments that block loopback servers (Hostinger returns
// ECONNREFUSED on 127.0.0.1:<random port>). So prerendering is disabled in
// vite.config.ts and this script renders "/" in-process from the built server
// bundle, then writes a static index.html + .htaccess. No server is started.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const clientDir = join(root, "dist", "client");
const serverEntry = join(root, "dist", "server", "server.js");
const indexFile = join(clientDir, "index.html");
const shellFile = join(clientDir, "_shell.html");

async function renderIndex() {
  if (existsSync(serverEntry)) {
    const mod = await import(pathToFileURL(serverEntry).href);
    const server = mod.default ?? mod;
    const res = await server.fetch(new Request("http://localhost/"), {}, {});
    if (res?.status && res.status >= 400) {
      throw new Error(`server render returned ${res.status}`);
    }
    return await res.text();
  }
  if (existsSync(shellFile)) return readFileSync(shellFile, "utf8");
  if (existsSync(indexFile)) return readFileSync(indexFile, "utf8");
  throw new Error("No server bundle, shell, or index.html found in dist/");
}

let html;
try {
  html = await renderIndex();
} catch (error) {
  console.error("[postbuild-static] Failed to render index.html:", error);
  process.exit(1);
}

writeFileSync(indexFile, html, "utf8");

const htaccess = `# Static SPA hosting (Hostinger / Apache / LiteSpeed)
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteRule ^index\\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>

<IfModule mod_headers.c>
  # Hashed build assets are immutable
  <FilesMatch "\\.(js|css|woff2?|png|jpg|jpeg|gif|svg|webp|avif|ico)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  # Never cache the SPA shell
  <FilesMatch "^index\\.html$">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
  </FilesMatch>
</IfModule>
`;

writeFileSync(join(clientDir, ".htaccess"), htaccess, "utf8");

console.log("[postbuild-static] Rendered dist/client/index.html (in-process, no server)");
console.log("[postbuild-static] Wrote dist/client/.htaccess");
console.log("[postbuild-static] Upload the CONTENTS of dist/client to your web root (public_html).");
