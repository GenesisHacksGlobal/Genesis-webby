import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/geist-mono/index.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/home.css'
import './styles/print.css'
import './styles/pages.css'
import App from './App'

const container = document.getElementById('root')!
const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)

/**
 * React recovered from an error by rendering on the client, usually a hydration mismatch: the
 * server HTML differed from the first client render. Logged with the path so browser tests catch it.
 */
function onRecoverableError(error: unknown, info: { componentStack?: string | null }) {
  const cause = error instanceof Error && error.cause ? error.cause : null
  console.error(`[hydrate] recoverable error on ${location.pathname}:`, error, ...(cause ? ['\ncause:', cause] : []), info.componentStack ?? '')
}

/**
 * The page is already painted from the pre-rendered HTML (scripts/prerender.mjs), so the font wait
 * only delays hydration and the effects that split headings into masked lines. Give the
 * self-hosted fonts a moment to land first, but never more than 300 ms.
 */
const fontsReady = Promise.race([
  Promise.all([
    document.fonts.load('700 1em "Bricolage Grotesque Variable"'),
    document.fonts.load('400 1em "Bricolage Grotesque Variable"'),
    document.fonts.load('italic 400 1em "Instrument Serif"'),
    document.fonts.load('400 1em "Geist Mono Variable"'),
  ]),
  new Promise((r) => setTimeout(r, 300)),
]).catch(() => undefined)

fontsReady.then(() => {
  // Pre-rendered page: adopt its HTML. Dev server or a page without server HTML: render from scratch.
  if (container.firstElementChild) hydrateRoot(container, app, { onRecoverableError })
  else createRoot(container, { onRecoverableError }).render(app)
})
