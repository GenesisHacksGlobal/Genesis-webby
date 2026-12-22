/**
 * Runs after the client and SSR builds (npm `postbuild`). Every route gets real HTML: the app
 * rendered at build time (src/entry-server.tsx, built into .ssr/) inside <div id="root">, plus
 * its own <title>, description, canonical, robots and Open Graph tags. The page paints before
 * any JavaScript runs, link previews and crawlers see the right page, and the client hydrates
 * the HTML instead of replacing it (src/main.tsx).
 *
 * Each page's <head> also preloads what hydration needs, so it never waits on a request chain:
 * the route's lazy page chunk and the chunks it imports (modulepreload), their CSS (stylesheet),
 * and the three latin font files the first paint uses.
 *
 * Reads:
 *   dist/.routes.json          route table and meta (route-manifest plugin in vite.config.ts)
 *   dist/.vite/manifest.json   client chunk map (build.manifest in vite.config.ts)
 *   .ssr/entry-server.js       render(url), from `vite build --ssr`
 * Writes:
 *   dist/<route>.html   served at /<route> by Vercel `cleanUrls` (vercel.json)
 *   dist/404.html       served with HTTP 404 for every unknown URL; the app renders NotFound
 *   dist/sitemap.xml    indexable routes only (no noindex pages, nothing under /certificates/)
 * Then deletes the two build-time JSON files, so dist/ ships no manifests and no server code.
 * Any route that fails to render fails the build.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const ROUTES_FILE = join(DIST, '.routes.json')
const VITE_MANIFEST = join(DIST, '.vite', 'manifest.json')
const SSR_ENTRY = join(ROOT, '.ssr', 'entry-server.js')

for (const file of [ROUTES_FILE, VITE_MANIFEST, SSR_ENTRY]) {
  if (!existsSync(file)) {
    console.error(`prerender: ${relative(ROOT, file)} missing. Run \`npm run build\` (client build, then the SSR build) first.`)
    process.exit(1)
  }
}

/**
 * The lazy page module each route renders, mirroring the <Route> table in src/App.tsx. A route
 * missing here fails the build: add it in both places.
 */
const PAGES = [
  ['/', 'src/pages/home/Home.tsx'],
  ['/about', 'src/pages/About.tsx'],
  ['/values', 'src/pages/Values.tsx'],
  ['/team', 'src/pages/Team.tsx'],
  ['/careers', 'src/pages/Careers.tsx'],
  ['/contact', 'src/pages/Contact.tsx'],
  ['/partner', 'src/pages/Partner.tsx'],
  ['/collaborate', 'src/pages/Collaborate.tsx'],
  ['/events', 'src/pages/Events.tsx'],
  ['/events/hackers-occupied-delhi', 'src/pages/Delhi.tsx'],
  ['/events/hackers-occupied-pune', 'src/pages/Pune.tsx'],
  ['/gallery', 'src/pages/Gallery.tsx'],
  ['/certificates/hackers-occupied-pune', 'src/pages/Certificates.tsx'],
  ['/guide', 'src/pages/guide/Guide.tsx'],
  [/^\/guide\/[^/]+\/[^/]+$/, 'src/pages/guide/Guide.tsx'],
  ['/privacy', 'src/pages/Legal.tsx'],
  ['/terms', 'src/pages/Legal.tsx'],
]
const NOT_FOUND_PAGE = 'src/pages/NotFound.tsx'
/** Rendered for 404.html: no real route lives here, so the app shows NotFound. */
const NOT_FOUND_URL = '/__404__'

function pageFor(path) {
  const hit = PAGES.find(([p]) => (typeof p === 'string' ? p === path : p.test(path)))
  if (!hit) throw new Error(`no page module for ${path}. Add the route to PAGES in scripts/prerender.mjs, in step with src/App.tsx.`)
  return hit[1]
}

/**
 * Latin files of the fonts the first paint uses: Bricolage Grotesque (all display type), Geist Mono
 * (header, stamps) and Instrument Serif italic (the second half of most page titles, which otherwise
 * jumps up a few pixels when the font swaps in). src/main.tsx loads all three before it hydrates.
 */
const FIRST_PAINT_FONTS = [
  'bricolage-grotesque-latin-standard-normal.woff2',
  'geist-mono-latin-wght-normal.woff2',
  'instrument-serif-latin-400-italic.woff2',
]

const { siteUrl, defaultImage, routes, notFound } = JSON.parse(readFileSync(ROUTES_FILE, 'utf8'))
const manifest = JSON.parse(readFileSync(VITE_MANIFEST, 'utf8'))
const template = readFileSync(join(DIST, 'index.html'), 'utf8')

const ROOT_TAG = '<div id="root"></div>'
if (template.split(ROOT_TAG).length !== 2) throw new Error(`prerender: dist/index.html must contain ${ROOT_TAG} exactly once`)

// The server render uses React's production build, as the browser does.
process.env.NODE_ENV ??= 'production'
const { render: renderApp } = await import(pathToFileURL(SSR_ENTRY).href)

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const urlFor = (path) => siteUrl + (path === '/' ? '/' : path)

/* ---- head links from the client manifest ---- */

function chunk(key) {
  const c = manifest[key]
  if (!c) throw new Error(`prerender: ${key} is not in dist/.vite/manifest.json`)
  return c
}
/** A chunk and every chunk it imports statically (dynamic imports load later, on demand). */
function withImports(key, seen = new Set()) {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const dep of chunk(key).imports ?? []) withImports(dep, seen)
  return seen
}
const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry)
if (!entryKey) throw new Error('prerender: dist/.vite/manifest.json has no entry chunk')
// index.html already loads these: Vite writes the entry script and its CSS into the template.
const entryChunks = withImports(entryKey)
const entryCss = new Set([...entryChunks].flatMap((k) => chunk(k).css ?? []))

function pageLinks(pageKey) {
  const chunks = [...withImports(pageKey)].filter((k) => !entryChunks.has(k))
  const css = [...new Set(chunks.flatMap((k) => chunk(k).css ?? []))].filter((f) => !entryCss.has(f))
  return [
    ...css.map((f) => `<link rel="stylesheet" crossorigin href="/${f}">`),
    ...chunks.map((k) => `<link rel="modulepreload" crossorigin href="/${chunk(k).file}">`),
  ]
}

const fontLinks = FIRST_PAINT_FONTS.map((name) => {
  const hits = Object.keys(manifest).filter((k) => k.endsWith(`/${name}`))
  if (hits.length !== 1) throw new Error(`prerender: expected one ${name} in dist/.vite/manifest.json, found ${hits.length}`)
  return `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${chunk(hits[0]).file}">`
})

/* ---- page HTML ---- */

/** Replace an existing tag, or fail loudly so a changed index.html cannot silently ship homepage tags. */
function replaceTag(html, re, tag) {
  if (!re.test(html)) throw new Error(`prerender: index.html has no tag matching ${re}`)
  return html.replace(re, () => tag)
}

function withMeta(meta) {
  let html = template
  html = replaceTag(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(meta.title)}</title>`)
  html = replaceTag(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(meta.description)}" />`)
  html = replaceTag(html, /<meta name="robots"[^>]*>/, `<meta name="robots" content="${meta.noindex ? 'noindex, follow' : 'index, follow'}" />`)
  html = replaceTag(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(meta.title)}" />`)
  html = replaceTag(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(meta.description)}" />`)
  html = replaceTag(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(siteUrl + (meta.image || defaultImage))}" />`)
  if (meta.path) {
    html = replaceTag(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(urlFor(meta.path))}" />`)
    html = replaceTag(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(urlFor(meta.path))}" />`)
  } else {
    // Not-found page: no canonical, no og:url.
    html = replaceTag(html, /\s*<meta property="og:url"[^>]*>/, '')
    html = replaceTag(html, /\s*<link rel="canonical"[^>]*>/, '')
  }
  return html
}

/** Renders url and checks the result is a whole page the CSP allows. */
async function renderBody(url) {
  const body = await renderApp(url)
  if (!body.includes('<main id="main"')) throw new Error('the render has no <main id="main">')
  // CSP: script-src 'self' blocks inline scripts. React adds them only for boundaries it streams in later.
  if (/<script\b/i.test(body)) throw new Error('the render contains an inline <script>, which the CSP blocks')
  if (body.includes('<!--$?-->') || body.includes('<!--$!-->')) throw new Error('a Suspense boundary did not finish on the server')
  return body
}

async function page(meta, url, pageKey) {
  let body = await renderBody(url)
  // React puts preload links for the page's eager images first in its output. They belong in <head>.
  const hoisted = body.match(/^(?:<link\b[^>]*>)+/)?.[0] ?? ''
  body = body.slice(hoisted.length)
  const head = [...fontLinks, ...pageLinks(pageKey), ...(hoisted.match(/<link\b[^>]*>/g) ?? [])]
  let html = withMeta(meta)
  html = html.replace(/\s*<\/head>/, (end) => head.map((l) => `\n    ${l}`).join('') + end)
  html = html.replace(ROOT_TAG, () => `<div id="root">${body}</div>`)
  return html
}

function write(file, html) {
  const out = join(DIST, file)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, html)
}

const started = performance.now()
const failed = []
const jobs = [
  ...routes.map((r) => ({ meta: r, url: r.path, file: r.path === '/' ? 'index.html' : `${r.path.slice(1)}.html` })),
  { meta: notFound, url: NOT_FOUND_URL, file: '404.html', pageKey: NOT_FOUND_PAGE },
]
// One at a time: the render shares module state (lazy pages, the router) across calls.
for (const job of jobs) {
  try {
    write(job.file, await page(job.meta, job.url, job.pageKey ?? pageFor(job.url)))
  } catch (err) {
    failed.push(job.url)
    console.error(`prerender: ${job.url} failed to render:`)
    console.error(err)
  }
}
if (failed.length) {
  console.error(`prerender: ${failed.length} route(s) failed: ${failed.join(', ')}`)
  process.exit(1)
}

const indexable = routes.filter((r) => !r.noindex && !r.path.startsWith('/certificates/'))
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...indexable.map((r) => `  <url><loc>${esc(urlFor(r.path))}</loc></url>`),
  '</urlset>',
  '',
].join('\n')
writeFileSync(join(DIST, 'sitemap.xml'), sitemap)
rmSync(ROUTES_FILE)
rmSync(join(DIST, '.vite'), { recursive: true, force: true })

const ms = Math.round(performance.now() - started)
console.log(`prerender: ${routes.length} pages and 404.html rendered in ${ms} ms, sitemap.xml (${indexable.length} URLs)`)
