# Deploying to Hostinger (static hosting)

This project now builds as a **client-side single-page app (SPA)**. The build
output is plain static files (`index.html` + `assets/`), so it works on any
Hostinger plan: shared hosting, Cloud, or VPS.

> The old build produced a Vercel serverless bundle (`.vercel/output`) with no
> `index.html`. Uploading that to `public_html` is what caused the **403
> Forbidden** — there was no index document for the server to serve.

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
