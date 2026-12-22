import { expect, test } from '@playwright/test'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import ts from 'typescript'
import { PHOTO_WIDTHS } from '../../src/data/images'
import { GALLERY, GROUP_PHOTO, PUNE_STORY, SITE_URL } from '../../src/data/site'
import { DIST, INDEXED, REMOTE, ROUTES } from './support/site'
import { badWording } from './support/wording'

/**
 * What ships. Reads dist/ as Vercel would upload it; no page is opened in a browser, so one project is enough.
 * Audit of 19 Dec 2026: fonts, unapproved logos and the participant data (pages 16, 17 and 19).
 */
test.describe('build', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'the files are the same for every browser, so only the chromium project reads them')
  test.skip(REMOTE, 'dist/ may not be the build behind PLAYWRIGHT_BASE_URL')

  const files = (dir = DIST): string[] => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)])) : [])
  const inDist = (file: string) => relative(DIST, file).split(sep).join('/')
  const list = () => files().map(inDist)

  test('dist/ holds a build', () => {
    expect(list()).toEqual(expect.arrayContaining(['index.html', '404.html', 'sitemap.xml', 'robots.txt']))
  })

  test('the pages under test are this build', async ({ request }) => {
    // A server already on the port is reused, so it may be serving another checkout or an older build.
    expect((await (await request.get('/')).text()) === readFileSync(join(DIST, 'index.html'), 'utf8'), 'the server answers with dist/index.html; if not, stop it and run again').toBe(true)
  })

  test('only the three open fonts ship', () => {
    const fonts = list().filter((f) => /\.(woff2?|ttf|otf|eot)$/i.test(f))
    console.log(`fonts in dist/ (${fonts.length}):\n  ${fonts.join('\n  ')}`)
    const open = ['bricolage-grotesque', 'geist-mono', 'instrument-serif']
    expect(fonts.filter((f) => !open.some((name) => basename(f).startsWith(`${name}-`))), 'fonts nobody has cleared').toEqual([])
    for (const name of open) expect(fonts.some((f) => basename(f).startsWith(`${name}-`)), `${name} ships`).toBe(true)
    // A face can also come from another host, or sit inside the stylesheet.
    const css = files().filter((f) => f.endsWith('.css')).map((f) => readFileSync(f, 'utf8')).join('\n')
    const sources = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].flatMap(([rule]) => [...rule.matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]))
    expect(sources.filter((s) => !open.some((name) => basename(s).startsWith(`${name}-`))).map((s) => s.slice(0, 80)), '@font-face sources').toEqual([])
  })

  test('no brand logos ship', () => {
    expect(list().filter((f) => /^(sponsors|brand-logos)\//.test(f))).toEqual([])
  })

  test('no server code or participant data ships', () => {
    expect(list().filter((f) => /(^|\/)(api|_data|\.ssr|data)\//.test(f) || /\.(csv|xlsx?|env|map)$/i.test(f))).toEqual([])
  })

  test('the sitemap lists exactly the pages open to search engines', () => {
    const locs = [...readFileSync(join(DIST, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs.every((l) => l.startsWith(SITE_URL)), `every address starts with ${SITE_URL}`).toBe(true)
    expect(locs.map((l) => l.slice(SITE_URL.length) || '/').sort()).toEqual([...INDEXED].sort())
  })

  test('every route has its own HTML file', () => {
    const missing = ROUTES.filter((path) => !existsSync(join(DIST, path === '/' ? 'index.html' : `${path}.html`)))
    expect(missing).toEqual([])
  })

  test('every gallery photo has its smaller copies', () => {
    const used = [...GALLERY, ...PUNE_STORY, GROUP_PHOTO].map((p) => p.src).filter((src) => src.startsWith('/gallery/'))
    const shipped = list().filter((f) => /^gallery\/.+\.webp$/.test(f) && !/-\d+\.webp$/.test(f)).map((f) => `/${f}`)
    const wanted = [...new Set([...used, ...shipped])].flatMap((src) => [src, ...PHOTO_WIDTHS.map((w) => src.replace(/\.webp$/, `-${w}.webp`))])
    expect(wanted.length).toBeGreaterThan(0)
    expect(wanted.filter((src) => !existsSync(join(DIST, src)) || !statSync(join(DIST, src)).size)).toEqual([])
  })

  /** 'Isn&#x27;t' → "Isn't" */
  const decoded = (html: string) =>
    html
      .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&(quot|apos|nbsp|lt|gt|amp);/g, (_, n: string) => ({ quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', amp: '&' })[n]!)

  test('no withdrawn wording in the HTML', () => {
    const bad = files()
      .filter((f) => f.endsWith('.html'))
      .flatMap((f) => {
        const html = readFileSync(f, 'utf8')
        // Twice: as written, for titles and attributes, and without tags, for a phrase split by one.
        return [...new Set([...badWording(decoded(html)), ...badWording(decoded(html.replace(/<!--.*?-->|<[^>]+>/gs, '')))])].map((b) => `${inDist(f)}: ${b}`)
      })
    expect(bad).toEqual([])
  })

  /** The strings in a script. Code itself is left out: `180+x` is arithmetic, not a claim. */
  function strings(file: string): string {
    const found: string[] = []
    const walk = (node: ts.Node) => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) found.push(node.text)
      ts.forEachChild(node, walk)
    }
    walk(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS))
    return found.join('\n')
  }

  test('no withdrawn wording in the scripts', () => {
    const scripts = files().filter((f) => f.endsWith('.js'))
    expect(scripts.length).toBeGreaterThan(0)
    expect(scripts.flatMap((f) => badWording(strings(f)).map((b) => `${inDist(f)}: ${b}`))).toEqual([])
  })
})
