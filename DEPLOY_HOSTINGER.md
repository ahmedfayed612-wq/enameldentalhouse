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

## 5. Clinic media (photos & videos)

Never reference `/__l5e/...` URLs in code — those are Lovable's sandbox asset
paths and return 404 on a real host. Files are imported from `src/assets` (or
served from `public/`) so Vite emits them into `dist/client/assets`.

| Content | How to add it |
| --- | --- |
| Before/after carousel | Drop `carousel6.jpg` (jpg/jpeg/png/webp) into `src/assets`. Each image is one finished composition; order follows the number. |
| Video testimonial | Drop `testimonial2.mp4` into `src/assets` (+ optional `testimonial2-poster.jpg`), then add a caption to `CAPTIONS` in `src/components/landing/VideoTestimonials.tsx`. |
| Doctor photo | Replace `public/dr-mohamed-ibrahim.jpeg` (square works best). |

`src/lib/media.ts` discovers carousel and testimonial files automatically, so
adding a file is enough — no code changes needed for carousel images.

## 6. Google reviews

The reviews section calls the Google Places API (New) directly from the browser.
The key needs:

1. **Places API (New)** enabled on its Google Cloud project (billing on).
2. An **HTTP referrer** restriction that allows the deployed origin, e.g.
   `https://enameldentalhouse.com/*` and `https://www.enameldentalhouse.com/*`.
3. `Places API (New)` allowed in the key's *API restrictions*.

The Lovable connector key currently returns `403 PERMISSION_DENIED` because the
API is not enabled on its project. To use your own key, set it in `.env`:

```bash
VITE_GOOGLE_PLACES_API_KEY="AIza…"
```

and rebuild. When the key is unavailable the section shows a "read reviews on
Google" link, so the page never looks broken.

## 7. Google Maps embed

The map is a keyless Google Maps embed centred on the clinic's coordinates
(`30.2163, 31.4556`, resolved from the listing's plus code `8G2H6F84+G6G`). If
the clinic moves, update `LAT` / `LNG` in `src/components/landing/Location.tsx`.
The old `?q=place_id:…` embed no longer renders without an API key.

For a fully custom embed, paste the URL from Google Maps → *Share → Embed a map*
into `MAP_EMBED_SRC` instead.

## 8. Analytics (Google Tag Manager)

`GTM-5FRDVQQV` is injected by `scripts/postbuild-static.mjs` directly after
`<head>` (plus the `<noscript>` fallback after `<body>`) in the generated
`dist/client/index.html`. Because that one file serves every SPA route, the tag
is on every page — including `/admin/*`, which you may want to exclude with a
GTM trigger condition if staff traffic should not appear in GA4.

The injection only happens during `npm run build`, so the tag is not present in
`npm run dev` or pre-deploy previews. GA4's "page changes based on browser
history events" option must be enabled in the GTM container for client-side
navigations to be counted.

## Optional: host-specific build output

If a host asks for a "publish directory", use **`dist/client`**.
