import { StrictMode } from 'react'
import { prerender } from 'react-dom/static'
import { StaticRouter } from 'react-router-dom'
import App from './App'

/**
 * Server entry. Built into .ssr/ by `vite build --ssr src/entry-server.tsx --outDir .ssr` and called
 * at build time by scripts/prerender.mjs, which puts the result inside each route's <div id="root">.
 * Renders the same tree as src/main.tsx, with StaticRouter in place of BrowserRouter, so the client
 * hydrates the server HTML instead of replacing it.
 *
 * `prerender` waits for every lazy() page to load, so the HTML holds the whole page, never the
 * Suspense fallback. Throws if any part of the tree fails to render, which fails the build.
 */
export async function render(url: string): Promise<string> {
  const errors: unknown[] = []
  const { prelude } = await prerender(
    <StrictMode>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </StrictMode>,
    {
      // React moves a large finished Suspense boundary into a hidden block plus an inline <script>
      // that swaps it in. The CSP (script-src 'self') blocks inline scripts, so never split it out.
      progressiveChunkSize: Number.POSITIVE_INFINITY,
      // An error inside a Suspense boundary would otherwise ship that boundary's fallback silently.
      onError: (error) => {
        errors.push(error)
      },
    },
  )
  const html = await new Response(prelude).text()
  if (errors.length) throw errors[0]
  return html
}
