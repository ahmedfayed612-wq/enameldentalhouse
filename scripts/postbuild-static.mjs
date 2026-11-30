// Post-build step for static hosting (Hostinger / any Apache/LiteSpeed host).
//
// TanStack Start's SPA mode emits the entry document as `_shell.html`. Static
// hosts need it at `index.html`, plus a rewrite rule so client-side routes like
// /admin/appointments fall back to the SPA shell instead of returning 404/403.

import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const clientDir = join(process.cwd(), "dist", "client");
const shell = join(clientDir, "_shell.html");
const index = join(clientDir, "index.html");

if (!existsSync(shell)) {
  console.error(`[postbuild-static] Missing ${shell}. Did the SPA build run?`);
  process.exit(1);
}

copyFileSync(shell, index);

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

console.log("[postbuild-static] Wrote dist/client/index.html and dist/client/.htaccess");
console.log("[postbuild-static] Upload the CONTENTS of dist/client to your web root (public_html).");
