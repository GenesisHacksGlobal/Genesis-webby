import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { allPaths, metaFor, NOT_FOUND } from './src/data/routes'
import { SITE_URL } from './src/data/site'

/**
 * Hands the route table to scripts/prerender.mjs (run as `postbuild`), which writes one HTML
 * page per route with the server-rendered app inside #root and its own title, description,
 * canonical and Open Graph tags, plus 404.html and sitemap.xml. Routes come from
 * src/data/routes.ts, the same table the app uses. Client build only.
 */
function routeManifest(): Plugin {
  return {
    name: 'genesis-route-manifest',
    apply: 'build',
    applyToEnvironment: (environment) => environment.config.consumer === 'client',
    generateBundle() {
      const pick = (path: string | null, m: ReturnType<typeof metaFor>) => ({
        path,
        title: m.title,
        description: m.description,
        noindex: !!m.noindex,
        image: m.image ?? null,
      })
      const manifest = {
        siteUrl: SITE_URL,
        defaultImage: '/images/og-genesis.jpg',
        routes: allPaths().map((p) => pick(p, metaFor(p))),
        notFound: pick(null, NOT_FOUND),
      }
      this.emitFile({ type: 'asset', fileName: '.routes.json', source: JSON.stringify(manifest, null, 1) })
    },
  }
}

/**
 * Two builds run from this config (package.json "build"):
 * - the client build into dist/, with dist/.vite/manifest.json so the prerender can find each
 *   route's page chunk and its CSS;
 * - the SSR build of src/entry-server.tsx into .ssr/ (`vite build --ssr`), which the prerender
 *   imports to render every route's HTML. It never ships: dist/ holds no server code.
 */
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), routeManifest()],
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    manifest: !isSsrBuild,
    // The server bundle only renders HTML; it needs no copy of public/.
    copyPublicDir: !isSsrBuild,
    // Libraries change far less often than the site, so returning visitors keep them cached across
    // deploys, and a browser fetches the pieces in parallel. Server build: one file, no splitting.
    rolldownOptions: isSsrBuild
      ? {}
      : {
          output: {
            codeSplitting: {
              groups: [
                { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
                { name: 'motion', test: /node_modules[\\/](gsap|lenis)[\\/]/ },
              ],
            },
          },
        },
  },
  ssr: {
    // gsap ships ES modules in a package without "type": "module", so Node cannot load it (or its
    // plugins: ScrollTrigger, SplitText, Flip) as an external. Bundle it into the server build.
    noExternal: ['gsap'],
  },
}))
