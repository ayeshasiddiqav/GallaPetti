import { useId } from 'react'

// Brass hasp (latch plate) in SVG: hinge knuckle on top, a teardrop plate
// with an engraved border, and a slot (a real hole) for the staple below it.
export function Latch() {
  const id = useId().replace(/:/g, '')
  const plate = 'M13 12 H47 V66 C47 90 39 104 30 118 C21 104 13 90 13 66 Z'
  const slot = 'M24.5 75 H35.5 A3 3 0 0 1 38.5 78 V86 A3 3 0 0 1 35.5 89 H24.5 A3 3 0 0 1 21.5 86 V78 A3 3 0 0 1 24.5 75 Z'

  return (
    <svg viewBox="0 0 60 120" width="100%" height="100%" aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id={`plate-${id}`} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0" stopColor="#7A4E1C" />
          <stop offset="0.28" stopColor="#C28840" />
          <stop offset="0.5" stopColor="#F3DC9C" />
          <stop offset="0.68" stopColor="#C28840" />
          <stop offset="1" stopColor="#6E4416" />
        </linearGradient>
        {/* Cylinder shading for the hinge knuckle */}
        <linearGradient id={`knuckle-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6E4416" />
          <stop offset="0.35" stopColor="#F3DC9C" />
          <stop offset="0.6" stopColor="#C28840" />
          <stop offset="1" stopColor="#4A2C0C" />
        </linearGradient>
        <linearGradient id={`glint-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFF6DA" stopOpacity="0" />
          <stop offset="0.5" stopColor="#FFF6DA" stopOpacity="0.65" />
          <stop offset="1" stopColor="#FFF6DA" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`clip-${id}`}>
          <path d={plate} />
        </clipPath>
      </defs>

      {/* Plate with the slot cut out (evenodd makes the slot a hole) */}
      <path d={`${plate} ${slot}`} fillRule="evenodd" fill={`url(#plate-${id})`} stroke="#4A2C0C" strokeWidth="0.8" />
      {/* Engraved inner border + small floral mark */}
      <path
        d="M17 16 H43 V66 C43 87 36 99 30 110 C24 99 17 87 17 66 Z"
        fill="none"
        stroke="#6E4416"
        strokeWidth="0.7"
        opacity="0.85"
      />
      <g transform="translate(30 44)" fill="none" stroke="#6E4416" strokeWidth="0.7" opacity="0.9">
        <ellipse rx="3" ry="9" />
        <ellipse rx="3" ry="9" transform="rotate(60)" />
        <ellipse rx="3" ry="9" transform="rotate(-60)" />
        <circle r="1.6" fill="#6E4416" />
      </g>
      {/* Bevel around the slot */}
      <path d={slot} fill="none" stroke="#3A2008" strokeWidth="1" />

      {/* Moving glint, clipped to the plate */}
      <g clipPath={`url(#clip-${id})`}>
        <g transform="skewX(-15)">
          <rect className="gp-glint" x="0" y="0" width="22" height="120" fill={`url(#glint-${id})`} />
        </g>
      </g>

      {/* Hinge knuckle with rivet caps */}
      <rect x="6" y="1" width="48" height="12" rx="6" fill={`url(#knuckle-${id})`} stroke="#4A2C0C" strokeWidth="0.8" />
      <line x1="22" y1="1.5" x2="22" y2="12.5" stroke="#4A2C0C" strokeWidth="0.7" />
      <line x1="38" y1="1.5" x2="38" y2="12.5" stroke="#4A2C0C" strokeWidth="0.7" />
    </svg>
  )
}
