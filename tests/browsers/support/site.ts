/** What the suite runs on: every page in the site's own route table, and the build in dist/. */
import { resolve } from 'node:path'
import { allPaths, metaFor } from '../../../src/data/routes'

/** True when PLAYWRIGHT_BASE_URL points the run at a deployed site. dist/ may then hold another build, so no test reads it. */
export const REMOTE = !!process.env.PLAYWRIGHT_BASE_URL
export const DIST = resolve(process.cwd(), 'dist')

/** From src/data/routes.ts, so a page added there is tested without touching the tests. */
export const ROUTES = allPaths()
/** The pages search engines are given: drafts and the certificate page are `noindex`. */
export const INDEXED = ROUTES.filter((path) => !metaFor(path).noindex && !path.startsWith('/certificates/'))
/** An address no page answers, for the 404 page. */
export const UNKNOWN = '/no-such-page'

/** '/' → 'home', '/guide/planning/budget' → 'guide_planning_budget' */
export const fileName = (path: string) => (path === '/' ? 'home' : path.slice(1).replace(/[^\w-]+/g, '_'))
