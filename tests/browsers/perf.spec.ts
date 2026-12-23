import { expect, test } from '@playwright/test'
import { photos, visit } from './support/visit'

/**
 * What the home page costs, on a first visit with the intro. Audit of 19 Dec 2026, page 18.
 * Every figure is written into the report; the budgets are soft, so all of them are measured even
 * when one is over. Bytes are the same on any machine. Times are not: this is an unthrottled
 * browser on whatever runs the suite, so compare them only with earlier runs on the same machine,
 * and measure alone with `--workers=1`.
 */
const BUDGET = {
  chromium: { imageBytes: 2_500_000, longTasks: 6000, lcp: 4000 },
  'Pixel 7': { imageBytes: 2_500_000, longTasks: 6000, lcp: 4000 },
}

type Measured = { longTasks: number[]; lcp: { at: number; what: string } }

test('the weight and speed of the home page', async ({ page }, info) => {
  const budget = BUDGET[info.project.name as keyof typeof BUDGET]
  test.skip(!budget, 'long tasks and largest contentful paint are measured in Chromium only')

  await page.addInitScript(() => {
    const seen: Measured = { longTasks: [], lcp: { at: 0, what: 'nothing' } }
    ;(window as unknown as { measured: Measured }).measured = seen
    new PerformanceObserver((list) => list.getEntries().forEach((e) => seen.longTasks.push(e.duration))).observe({ type: 'longtask', buffered: true })
    new PerformanceObserver((list) =>
      (list.getEntries() as Array<PerformanceEntry & { element?: Element; url?: string }>).forEach((e) => {
        seen.lcp = { at: e.startTime, what: e.url ? new URL(e.url).pathname : `${e.element?.tagName.toLowerCase() ?? '?'}.${String(e.element?.getAttribute('class') ?? '').split(' ')[0]}` }
      }),
    ).observe({ type: 'largest-contentful-paint', buffered: true })
  })

  const images = new Map<string, number>()
  const sizes: Array<Promise<void>> = []
  page.on('requestfinished', (r) => {
    if (r.resourceType() === 'image' && r.url().startsWith('http'))
      sizes.push(r.sizes().then(({ responseBodySize }) => void images.set(r.url(), responseBodySize), () => undefined))
  })

  const measured = () => page.evaluate(() => (window as unknown as { measured: Measured }).measured)
  const sum = (tasks: number[]) => Math.round(tasks.reduce((n, t) => n + t, 0))

  await visit(page, '/', { intro: true })
  const loaded = await measured()
  await page.evaluate(() => window.suite.scroll('foot', 0.6, 120))
  await photos(page)
  await page.waitForLoadState('networkidle')
  await Promise.all(sizes)
  const all = await measured()

  const imageBytes = [...images.values()].reduce((n, b) => n + b, 0)
  const heaviest = [...images].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const kb = (n: number) => `${Math.round(n / 1000)} kB`
  const note = (type: string, description: string) => {
    info.annotations.push({ type, description })
    console.log(`[${info.project.name}] ${type}: ${description}`)
  }
  note('image bytes', `${kb(imageBytes)} in ${images.size} files (budget ${kb(budget.imageBytes)}); heaviest: ${heaviest.map(([url, b]) => `${new URL(url).pathname} ${kb(b)}`).join(', ')}`)
  note('long tasks', `${sum(loaded.longTasks)} ms until loaded, ${sum(all.longTasks)} ms after scrolling to the foot, in ${all.longTasks.length} tasks (budget ${budget.longTasks} ms)`)
  note('largest contentful paint', `${Math.round(loaded.lcp.at)} ms: ${loaded.lcp.what} (budget ${budget.lcp} ms)`)

  expect(images.size, 'images were measured').toBeGreaterThan(0)
  expect(loaded.lcp.at, 'a largest paint was measured').toBeGreaterThan(0)
  expect.soft(imageBytes, 'image bytes').toBeLessThanOrEqual(budget.imageBytes)
  expect.soft(sum(all.longTasks), 'sum of long tasks, ms').toBeLessThanOrEqual(budget.longTasks)
  expect.soft(loaded.lcp.at, 'largest contentful paint, ms').toBeLessThanOrEqual(budget.lcp)
})
