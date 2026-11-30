# Deploying to Hostinger (static hosting)

This project now builds as a **client-side single-page app (SPA)**. The build
output is plain static files (`index.html` + `assets/`), so it works on any
Hostinger plan: shared hosting, Cloud, or VPS.

## hPanel Git Deployments (recommended)

If you deploy from the connected Git repo via **hPanel → Websites → Deployments**,
use these settings. Hostinger's Node runtime is fine — a **static** site is
chosen by leaving the Entry file empty (no Node server runs).

| Setting | Value |
| --- | --- |
| Framework preset | `Other` |
| Branch | `main` |
| Node version | `22.x` |
| Runtime | `Node.js` |
| Root directory | `/` |
| Build command | `npm run build` |
| Package manager | `npm` |
| Output directory | `dist/client` |
| Entry file | **empty** (delete any existing value) |

The old `.vercel/output` + `__server.func/index.mjs` values are from the previous
Vercel build and cause a **503** because those files no longer exist.

### Fallback: run the bundled static server

If your plan will not accept an empty Entry file, point it at `server.mjs`
(relative to the root directory) and keep the rest of the settings above. That
file serves `dist/client` with SPA fallback, and the output directory is ignored
once an entry file is set for the `Other` preset.

```bash
node server.mjs   # PORT is provided by Hostinger
```

> The old build produced a Vercel serverless bundle (`.vercel/output`) with no
> `index.html`. Uploading that to `public_html` is what caused the **403
> Forbidden** — there was no index document for the server to serve.

### Why prerendering is disabled

TanStack Start's prerender/SPA crawl starts a temporary HTTP server on
`127.0.0.1:<random port>` and fetches it. Build environments that block loopback
connections (Hostinger's builder does) fail with:

```
ECONNREFUSED 127.0.0.1:36799
 → Failed to build the application
```

So `vite.config.ts` sets `tanstackStart.prerender.enabled: false`, and
`scripts/postbuild-static.mjs` renders `/` **in-process** by importing
`dist/server/server.js` and calling its `fetch()` handler. No socket is opened.
That produces `dist/client/index.html` plus `.htaccess`.

## 1. Build

```bash
npm ci
npm run build
```

The static site is written to **`dist/client/`**:

```
dist/client/
  index.html        <- SPA entry (required)
  .htaccess         <- SPA routing + caching (required for Apache/Hostinger)
  assets/           <- JS, CSS, fonts
  favicon.ico
```

## 2. Upload

Upload **the contents of `dist/client/`** (not the folder itself) into your
domain's web root:

```
public_html/
  index.html
  .htaccess
  assets/
  favicon.ico
```

Use hPanel → **File Manager** (or FTP). Make sure hidden files are visible so
`.htaccess` is uploaded too. Confirm `index.html` sits directly in
`public_html/` — not inside `public_html/dist/client/`.

## 3. Why `.htaccess` matters

`dist/client/.htaccess` rewrites unknown paths to `index.html` so client-side
routes such as `/admin/login` or `/admin/appointments` load the app instead of
returning 404/403. Without it, only `/` works.

If your plan is **LiteSpeed/Apache** (most Hostinger shared plans), the file is
picked up automatically.

## 4. Environment variables

Vite inlines `VITE_*` variables at build time from `.env`. That file is tracked
in this repo, so the Supabase URL/anon key are baked into the build. If you
rotate them, update `.env` and rebuild.

## 5. Google reviews

The reviews section calls the Google Places API (New) directly from the
browser. The browser API key must:

1. Have **Places API (New)** enabled in Google Cloud.
2. Allow your deployed origin as an HTTP referrer, e.g.
   `https://enameldentalhouse.com/*`.

If the key is restricted, the section shows a graceful "couldn't load reviews"
message; the rest of the site is unaffected.

## Optional: host-specific build output

If a host asks for a "publish directory", use **`dist/client`**.
