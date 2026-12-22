# Browser tests

Playwright opens every page of the site in six browsers and devices and checks the fixes from the audit of 19 December 2026. Run it before each release.

## Run it

```sh
npm install                 # once
npx playwright install      # once: downloads Chromium, Firefox and WebKit

npm run test:browsers                                               # all six projects
npm run test:browsers -- --project=chromium --project="Pixel 7"     # the quick pair, 5 to 15 minutes: failures wait longer
npm run test:browsers -- facts --project=chromium                   # one spec
npm run test:browsers -- --project=chromium -g "/partner"           # tests whose name contains "/partner"
```

The run builds the site and serves `dist/` on port 4173. If something already answers on that port, it is used as it is, without a new build: stop it first to test new code. `build.spec.ts` fails if that server answers with another build than the one in `dist/`. Set `PLAYWRIGHT_PORT` to use another port.

`tests/browsers/vercel-preview.config.mts` makes the local server answer as Vercel does, from the rules in `vercel.json`: the same headers, redirects and clean addresses, and a real 404. Plain `vite preview` answers 200 for every address.

### Against the live site or a preview

```sh
PLAYWRIGHT_BASE_URL=https://www.genesishacks.com npm run test:browsers -- --project=chromium
```

Nothing is built or served. The pages come from that address, and the expected facts come from the `src/data` you have checked out, so check out the commit that is deployed. `build.spec.ts` is skipped, because it reads `dist/`. No test sends a form, and Vercel Analytics is switched off during a run, so test visits are not counted.

### Projects

| Project | Engine | Stands for | Needs `npx playwright install` |
| --- | --- | --- | --- |
| `chromium` | Chromium, 1440 × 900 | Chrome and Edge | yes |
| `Pixel 7` | Chromium | Chrome on Android | yes (same download) |
| `firefox` | Firefox, 1440 × 900 | Firefox | yes |
| `webkit` | WebKit, 1440 × 900 | Safari on a Mac | yes |
| `iPhone 14` | WebKit | every iPhone browser | yes (same download) |
| `iPad (gen 7)` | WebKit | Safari on iPad | yes (same download) |

One engine at a time: `npx playwright install webkit`. On Linux, add `--with-deps`. The suite was written on a machine with Chromium only, so **the Firefox and WebKit projects have never been run**. Look into their first failures before trusting them: the cause may be the test. Emulated phones do not replace a check on a real one.

### Settings

| Variable | Use |
| --- | --- |
| `PLAYWRIGHT_BASE_URL` | Test a deployed site and start no server |
| `PLAYWRIGHT_PORT` | Local port, 4173 by default |
| `PLAYWRIGHT_BANNED` | Names that must not appear on any page and cannot be written in this public repository, such as a host event that is not announced: `"first name\|second name"`. A match is reported by its number in the list. Without it, one test is skipped to say so. |
| `CI` | Retries a failed test once and refuses `test.only` |

## What each spec checks

Page numbers refer to the audit PDF.

### `routes.spec.ts`: every page, as a visitor gets it

The routes come from `allPaths()` in `src/data/routes.ts`, plus one unknown address. A new page is tested without touching the tests.

| Check | Why | Audit |
| --- | --- | --- |
| HTTP 200, or 404 for the unknown address | The 404 page must be a real 404 | 16 |
| More than 200 characters in `<main>`, in the HTML as served and after load | Every page used to arrive empty | 13, 16 |
| Text painted on the first screen is not taken away again | A pre-rendered page must not blink when its scripts start | 13 |
| No text is `visibility: hidden` before it is scrolled to | Screen readers and find-in-page skip such text | 14, 15 |
| After scrolling down and back, no text is hidden or below 40% opacity | "Sections invisible until scrolled to" and words left at 14% | 14 |
| No heading cut off by its line mask, no counter short of its final figure | "33 teams" shown against 100 | 14 |
| The same three, after pressing End, and with reduced motion | A jump used to skip the reveals | 14 |
| No sideways scroll | The audit's own script | 25 |
| `alt` on every image, no `aria-label` without a role, `<li>` in every list, a caption on every table, no skipped heading level, no controls the Tab key reaches while nobody can see them | Screen readers and keyboards | 15 |
| No script errors, console errors, or files that fail to load (an HTTP error, or no answer at all) | The audit's own script. There is no list of allowed errors | 25 |

Screenshots of every page go to `shots/<project>/<route>.png`. In `home.png` some scenes are blank, because they play only while you scroll; `home_reduced-motion.png` shows them all.

The width is compared with the width of the device, not with `innerWidth`: a phone browser zooms out to fit a page that is too wide, and `innerWidth` grows with it.

The home page has scenes that scrolling plays and rewinds. They are listed in `STAGES` in `support/visit.ts`. Their text may be faint when it is not its turn, but it must have been readable at some point while on screen, and may never be `visibility: hidden`.

### `facts.spec.ts`: what the site says

Expected values are read from `src/data/site.ts`. Do not type a figure into a test.

| Check | Audit |
| --- | --- |
| Home: exact event count in the hero; name, role and figure on each proof plate; lineup total; cities counted as metros | 7, 8, 11 |
| `/partner` and `/about`: the same headline figures | 7, 8 |
| Delhi: the public date, and no archive venue or campus named while the venue is open | 12 |
| `/events`: "Latest partner event", with the right event | 8 |
| Pune: headcount and prize pool | 12 |
| Every page: none of the withdrawn lines in `support/wording.ts`, no exact day in Delhi's month while `datesConfirmed` is false, no time past the end of the event | 7 to 12 |
| Every page: nothing is loaded from `/sponsors/` or `/brand-logos/` | 19 |
| "Next up" cards show the Delhi date only when they lead to Delhi, and `/gallery` has one for Pune and one for Delhi | 12 |

When the Delhi dates are confirmed, set them in `src/data/site.json` as usual: the date and venue rules switch off with `datesConfirmed`.

### `behaviour.spec.ts`: what pages do

The intro plays on the home page only and clears by itself (13); each kind of page has its own footer heading (13); the 404 page links home and to the events (15); the contact form does not guess who is writing, and student forms ask for age (13); the menu changes page without a reload.

### `build.spec.ts`: what ships

Reads `dist/`, in the `chromium` project only, and first checks that the server under test serves that build. Only Bricolage Grotesque, Geist Mono and Instrument Serif ship as fonts; no logo folders; no server code or participant data; the sitemap lists exactly the pages that are open to search engines (drafts and the certificate page are `noindex`, so they are not in it); every gallery photo has its 640 and 960 px copies; no withdrawn wording in the HTML or in the scripts' strings. If a photo copy is missing, run `scripts/photo-variants.py`.

### `perf.spec.ts`: what the home page costs

Records image bytes, long tasks and largest contentful paint, in `chromium` and `Pixel 7` only. The budgets are at the top of the file, and are generous: tighten them. Bytes are the same everywhere. Times depend on the machine and on what else is running, so measure alone:

```sh
npm run test:browsers -- perf --project=chromium --project="Pixel 7" --workers=1
```

These are not the PageSpeed figures in the audit, which use a slow phone on slow 4G. Keep using PageSpeed or Lighthouse for those.

## Read the report

The terminal lists every test. The full report is a web page:

```sh
npx playwright show-report
```

Use the search box to filter by project (`p:chromium`), status (`s:failed`) or page name. Open a failed test to see each check that failed. Lines that start with `+` are what was found and should not be there, for example:

```
+ "4 texts, visibility: hidden from p.kicker.mono[data-fx="fade"]: "What we do", …"
```

That is four pieces of text, hidden by the element with those classes, and the first few words. The speed figures are under "Annotations" in the `perf` tests.

To step through a failure: `npm run test:browsers -- --project=chromium -g "part of its name" --trace on`, then open the trace from the report.

`shots/`, `playwright-report/` and `test-results/` are not committed.
