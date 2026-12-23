/**
 * Responsive copies of gallery photos. Each /gallery/…/<name>.webp original is 1280 px wide, and
 * scripts/photo-variants.py writes <name>-640.webp and <name>-960.webp next to it. Run that script
 * after adding a photo; tests/browsers/build.spec.ts fails the build check if a copy is missing.
 */
export const PHOTO_WIDTHS = [640, 960] as const

/** The srcset for a gallery photo (640 w, 960 w and the original), or undefined for any other image. */
export function photoSrcSet(src: string, width = 1280): string | undefined {
  const m = /^(\/gallery\/.+)\.webp$/.exec(src)
  if (!m) return undefined
  return [...PHOTO_WIDTHS.map((w) => `${m[1]}-${w}.webp ${w}w`), `${src} ${width}w`].join(', ')
}

/** `sizes` presets for the common layouts; pass an exact value when a layout differs. */
export const PHOTO_SIZES = {
  /** Edge to edge. */
  full: '100vw',
  /** Two columns from tablet up. */
  half: '(min-width: 768px) 50vw, 100vw',
  /** Three columns on desktop, two on tablet. */
  third: '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw',
  /** Small framed plates on the home page (about 330 px wide on desktop). */
  plate: '(min-width: 768px) 360px, 90vw',
} as const
