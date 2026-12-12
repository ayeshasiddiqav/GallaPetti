import { useId } from 'react'

// Thin Mughal jaali line art: an ogee arch filled with an
// interlocking-circle lattice and a rosette in the middle.
// Drawn in currentColor so the parent decides colour and opacity.
export function JaaliPattern({ className = '' }: { className?: string }) {
  // useId keeps the <pattern>/<clipPath> ids unique when many are on screen.
  const id = useId().replace(/:/g, '')
  const arch = 'M8 118 V52 Q8 26 50 6 Q92 26 92 52 V118 Z'

  return (
    <svg viewBox="0 0 100 120" className={className} fill="none" aria-hidden="true">
      <defs>
        <pattern id={`lattice-${id}`} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="6" stroke="currentColor" strokeWidth="0.6" />
          <circle cx="0" cy="0" r="6" stroke="currentColor" strokeWidth="0.6" />
          <circle cx="12" cy="0" r="6" stroke="currentColor" strokeWidth="0.6" />
          <circle cx="0" cy="12" r="6" stroke="currentColor" strokeWidth="0.6" />
          <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="0.6" />
        </pattern>
        <clipPath id={`arch-${id}`}>
          <path d={arch} />
        </clipPath>
      </defs>
      <rect width="100" height="120" fill={`url(#lattice-${id})`} clipPath={`url(#arch-${id})`} opacity="0.7" />
      <path d={arch} stroke="currentColor" strokeWidth="1.4" />
      <path d="M14 118 V54 Q14 31 50 13 Q86 31 86 54 V118" stroke="currentColor" strokeWidth="0.6" />
      {/* Eight-petal rosette */}
      <g transform="translate(50 64)" stroke="currentColor" strokeWidth="0.9">
        {[0, 45, 90, 135].map((deg) => (
          <ellipse key={deg} rx="4.5" ry="14" transform={`rotate(${deg})`} />
        ))}
        <circle r="3.5" />
      </g>
    </svg>
  )
}
