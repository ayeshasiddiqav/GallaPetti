import type { CSSProperties } from 'react'

// The big "Galla Petti" poster title.
// Two stacked copies of the same letters:
//  1. base layer: haldi fill, ink outline, 3D poster shadow
//  2. shine layer: transparent letters with a brass-white band that sweeps once
// Each letter is its own <span> so the letters can lift one after another.
// Mouse: plays on hover. Phone (no hover): plays once on load. See index.css.
export function PosterTitle({ text, className = '' }: { text: string; className?: string }) {
  const letters = [...text]
  const render = (letterClass: string) =>
    letters.map((ch, i) => (
      <span key={i} className={letterClass} style={{ '--i': i } as CSSProperties}>
        {ch === ' ' ? ' ' : ch}
      </span>
    ))

  return (
    <h1 className={`poster-hero poster-title relative inline-block ${className}`} aria-label={text}>
      <span aria-hidden="true">{render('poster-letter')}</span>
      <span aria-hidden="true" className="poster-shine-layer">
        {render('poster-letter poster-shine-letter')}
      </span>
    </h1>
  )
}
