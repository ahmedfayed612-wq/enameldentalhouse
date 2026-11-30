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
    // nitro/vite builds from this
    server: { entry: "server" },
    // Build as a client-only Single Page Application. The previous SSR/Vercel
    // serverless bundle cannot run on Hostinger (it produced a 403 because there
    // was no index.html at the web root). SPA mode emits a plain static site
    // (index.html + /assets) that can be uploaded to any web host.
    spa: { enabled: true },
  },
  // Disable the Nitro deploy plugin: no server runtime is needed for a static
  // SPA build, and we don't want a platform-specific bundle.
  nitro: false,
});
