import type { CSSProperties } from 'react'

// The big "Galla Petti" poster title.
// Two stacked copies of the same letters:
//  1. base layer: haldi fill, ink outline, 3D poster shadow
//  2. shine layer: transparent letters with a brass-white band that sweeps once
// Each letter is its own <span> so the letters can lift one after another.
// Mouse: plays on hover. Phone (no hover): plays once on load. See index.css.
//
// `scale` shrinks the WHOLE title (letters, outline and 3D shadow together), so the small copy in the
// app header looks exactly like the big one on the landing screen. `as` lets the header copy sit
// inside a button (a heading is not allowed there).
export function PosterTitle({ text, className = '', scale, as = 'h1' }: { text: string; className?: string; scale?: number; as?: 'h1' | 'span' }) {
  const letters = [...text]
  const render = (letterClass: string) =>
    letters.map((ch, i) => (
      <span key={i} className={letterClass} style={{ '--i': i } as CSSProperties}>
        {ch === ' ' ? ' ' : ch}
      </span>
    ))

  const Tag = as
  return (
    <Tag className={`poster-hero poster-title relative inline-block ${className}`} style={scale ? { zoom: scale } : undefined} aria-label={text}>
      <span aria-hidden="true">{render('poster-letter')}</span>
      <span aria-hidden="true" className="poster-shine-layer">
        {render('poster-letter poster-shine-letter')}
      </span>
    </Tag>
  )
}
