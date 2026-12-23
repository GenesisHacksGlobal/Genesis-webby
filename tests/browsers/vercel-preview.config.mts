/**
 * `vite preview` that answers the way Vercel does in production, so the browser tests see the same
 * statuses and headers on localhost as on www.genesishacks.com. Plain `vite preview` serves
 * index.html with HTTP 200 for every unknown URL, so the 404 test could only pass against Vercel.
 *
 * Read from vercel.json, so this stays in step with production:
 *  - `redirects`: answer 308 (permanent) or 307 with the new location (/sponsors → /partner, …).
 *  - `headers`: every matching rule's headers on every response (Content-Security-Policy and the rest),
 *    so a CSP violation shows up as a console error here as it would in production. One directive is
 *    left out, `upgrade-insecure-requests`: WebKit applies it to http://localhost too, and would ask
 *    for every script over https, which nothing serves here.
 *  - `cleanUrls` and `trailingSlash: false`: /about serves about.html; /about/ redirects to /about.
 *  - Unknown URLs get dist/404.html with HTTP 404, as Vercel does.
 *
 * Used by playwright.config.ts (webServer). The site's own vite.config.ts still builds dist/.
 * Run by hand: npx vite preview --config tests/browsers/vercel-preview.config.mts --port 4173 --strictPort
 */
import { defineConfig, type Plugin } from 'vite'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

const ROOT = process.cwd()
const DIST = resolve(ROOT, 'dist')

type Vercel = {
  redirects?: Array<{ source: string; destination: string; permanent?: boolean }>
  headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
}
const vercel: Vercel = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8'))

/**
 * vercel.json `source` patterns, as regular expressions. This file understands literal paths and
 * regex groups such as `/(.*)`; a named parameter (`/:slug`) throws, so a new rule cannot be
 * silently ignored here while production applies it.
 */
function sourceRe(source: string) {
  if (/:[A-Za-z]/.test(source)) throw new Error(`vercel-preview: named parameters are not supported here (${source}); extend sourceRe()`)
  return new RegExp(`^${source}$`)
}
const withoutUpgrade = (csp: string) => csp.split(/;\s*/).filter((d) => d && d !== 'upgrade-insecure-requests').join('; ')
const HEADER_RULES = (vercel.headers ?? []).map((r) => ({
  re: sourceRe(r.source),
  headers: r.headers.map((h) => (/^content-security-policy$/i.test(h.key) ? { ...h, value: withoutUpgrade(h.value) } : h)),
}))
const REDIRECTS = (vercel.redirects ?? []).map((r) => ({ re: sourceRe(r.source), to: r.destination, status: r.permanent === false ? 307 : 308 }))

const isFile = (p: string) => existsSync(p) && statSync(p).isFile()

/** True when Vercel would serve something at this path: a file in dist/, or a route shell (cleanUrls). */
function servable(pathname: string) {
  if (pathname === '/') return true
  const file = join(DIST, pathname)
  if (file !== DIST && !file.startsWith(DIST + sep)) return false
  return isFile(file) || isFile(`${file}.html`)
}

function vercelLike(): Plugin {
  return {
    name: 'genesis-vercel-like-preview',
    configurePreviewServer(server) {
      // Runs before Vite's own static and SPA-fallback middlewares.
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        let pathname: string
        try {
          pathname = decodeURIComponent(url.pathname)
        } catch {
          pathname = url.pathname
        }
        for (const rule of HEADER_RULES) if (rule.re.test(pathname)) for (const h of rule.headers) res.setHeader(h.key, h.value)

        const redirect = REDIRECTS.find((r) => r.re.test(pathname))
        const slash = pathname.length > 1 && pathname.endsWith('/') ? pathname.replace(/\/+$/, '') : null
        // cleanUrls: /about.html → /about, /index.html → /
        const html = pathname.endsWith('.html') && isFile(join(DIST, pathname)) ? pathname.slice(0, -'.html'.length).replace(/\/index$/, '/') : null
        const to = redirect ? redirect.to : (slash ?? html)
        if (to !== null && to !== undefined) {
          res.statusCode = redirect ? redirect.status : 308
          res.setHeader('Location', to + url.search)
          res.end()
          return
        }

        if ((req.method === 'GET' || req.method === 'HEAD') && !servable(pathname)) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(req.method === 'HEAD' ? undefined : readFileSync(join(DIST, '404.html')))
          return
        }
        next()
      })
    },
  }
}

export default defineConfig({
  // Never build with this file: it only serves what the site's own vite.config.ts built.
  plugins: [vercelLike()],
  preview: { open: false },
})
