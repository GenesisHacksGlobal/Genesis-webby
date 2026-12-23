import { useRef, useState, type PointerEvent } from 'react'
import { PHOTO_SIZES, photoSrcSet } from '../../data/images'
import { photo } from '../../data/site'
import './InkPhoto.css'

/**
 * A photograph shown as its engraved ink plate (public/story, drawn by scripts/engrave.py), developing
 * into the real photo on hover, or on a tap. The plate carries the alt text; the colour layer is
 * decorative, is only downloaded once someone asks for it, and develops once it has been decoded.
 */
export function InkPhoto({ file, className = '', fx = true, delay }: { file: string; className?: string; fx?: boolean; delay?: string }) {
  const p = photo(file)
  const [wanted, setWanted] = useState(false)
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const touch = useRef(false)

  const hover = (on: boolean) => (e: PointerEvent) => {
    touch.current = e.pointerType === 'touch'
    if (touch.current) return
    if (on) setWanted(true)
    setOpen(on)
  }
  const tap = () => {
    if (!touch.current) return
    setWanted(true)
    setOpen((o) => !o)
  }

  return (
    <div
      className={`frame inkp ${open && ready ? 'is-developed' : ''} ${className}`}
      data-fx={fx ? 'img' : undefined}
      data-delay={delay}
      data-develop
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      onClick={tap}
    >
      <img className="inkp__ink" src={`/story/${file}.webp`} alt={p.alt} loading="lazy" decoding="async" width={900} height={600} />
      {wanted && (
        <img
          className="inkp__photo"
          src={p.src}
          srcSet={photoSrcSet(p.src)}
          sizes={PHOTO_SIZES.plate}
          alt=""
          aria-hidden="true"
          width={p.width}
          height={p.height}
          onLoad={(e) => e.currentTarget.decode().then(() => setReady(true), () => setReady(true))}
        />
      )}
    </div>
  )
}
