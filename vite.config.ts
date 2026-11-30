// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    server: { entry: "server" },
    // Do NOT use SPA mode: its prerender step starts an HTTP server and crawls
    // it, which fails on build environments that block loopback servers
    // (Hostinger: ECONNREFUSED on 127.0.0.1:<random port>).
    //
    // Instead, the client + server bundles are built normally and
    // scripts/postbuild-static.mjs renders "/" in-process from the server
    // bundle, writing a plain static index.html. No server is started.
    prerender: { enabled: false },
  },
  // Disable the Nitro deploy plugin: no server runtime is needed for a static
  // SPA build, and we don't want a platform-specific bundle.
  nitro: false,
});
