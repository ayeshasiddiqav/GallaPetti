import { useId, type CSSProperties } from 'react'

// Brass L-shaped corner bracket with a carved curl and two rivets.
// Drawn for the top-left corner; flip it with CSS scale for other corners.
export function CornerPlate({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 40 40" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id={`b-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E8C77A" />
          <stop offset="0.35" stopColor="#C28840" />
          <stop offset="0.7" stopColor="#E8C77A" />
          <stop offset="1" stopColor="#7A4E1C" />
        </linearGradient>
        <radialGradient id={`r-${id}`} cx="0.35" cy="0.3" r="0.7">
          <stop offset="0" stopColor="#FFF1C8" />
          <stop offset="0.5" stopColor="#C28840" />
          <stop offset="1" stopColor="#5A3510" />
        </radialGradient>
      </defs>
      {/* L bracket with a scalloped inner edge */}
      <path
        d="M0 0 H38 Q36 6 30 7 Q24 8 22 12 Q14 12 12 22 Q8 24 7 30 Q6 36 0 38 Z"
        fill={`url(#b-${id})`}
        stroke="#5A3510"
        strokeWidth="0.6"
      />
      {/* engraved line following the edge */}
      <path d="M3 3 H31 Q26 9 19 10 Q11 11 10 19 Q9 26 3 31 Z" fill="none" stroke="#7A4E1C" strokeWidth="0.6" opacity="0.8" />
      <circle cx="7" cy="7" r="2.6" fill={`url(#r-${id})`} />
      <circle cx="22" cy="5" r="1.6" fill={`url(#r-${id})`} />
      <circle cx="5" cy="22" r="1.6" fill={`url(#r-${id})`} />
    </svg>
  )
}
