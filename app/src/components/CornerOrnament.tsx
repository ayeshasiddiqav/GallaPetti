import type { CSSProperties } from 'react'

// Mughal floral corner ornament in thin brass line art: a lotus pointing into
// the corner with vine tendrils running along both edges.
// Drawn for the top-left corner; mirror it with CSS scale for the others.
export function CornerOrnament({ className = '', style }: { className?: string; style?: CSSProperties }) {
  // One vine along the top edge; the left-edge vine is the same path mirrored
  // across the diagonal (matrix(0 1 1 0 0 0) swaps x and y).
  const vine = (
    <g>
      <path d="M34 9 C46 9 50 17 61 15 C71 13 74 7 86 8 C92 8.5 96 10 99 12" />
      <path d="M61 15 c3 -7 12 -6 11 0 c-0.6 3.4 -5 3.6 -5.4 0.6" />
      <path d="M46 11 c-2 5 2 9 6 7" />
      <path d="M78 8.5 c1 -4.5 6 -5 7.5 -2" />
      <circle cx="92" cy="14.5" r="1.1" />
      <circle cx="54" cy="5" r="0.9" />
    </g>
  )

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {vine}
      <g transform="matrix(0 1 1 0 0 0)">{vine}</g>
      {/* Lotus: three petals pointing diagonally out of the corner */}
      <g transform="translate(13 13) rotate(45)">
        <path d="M0 0 C6 7 6 19 0 27 C-6 19 -6 7 0 0 Z" />
        <path d="M0 3 C10 7 15 15 13 23 C8 18 3 12 0 3 Z" />
        <path d="M0 3 C-10 7 -15 15 -13 23 C-8 18 -3 12 0 3 Z" />
        <path d="M0 8 V20" strokeWidth="0.7" />
      </g>
      <circle cx="9" cy="9" r="2.2" />
      {/* Small arc framing the lotus */}
      <path d="M40 4 A36 36 0 0 0 4 40" strokeWidth="0.7" strokeDasharray="1.5 3" />
    </svg>
  )
}
