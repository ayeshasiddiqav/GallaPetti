// Page background: aubergine, a VERY faint slowly rotating sunburst
// (vintage red/cream rays), soft paper grain and a warm vignette.
// Fixed behind everything and ignored by the mouse.
export function SunburstBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-aubergine-950">
      {/* Sunburst: 0.03 opacity, one turn every 120s */}
      <div
        className="absolute top-1/2 left-1/2 h-[220vmax] w-[220vmax] opacity-[0.03]"
        style={{
          transform: 'translate(-50%, -50%)',
          background: 'repeating-conic-gradient(from 0deg, #9B0020 0deg 7.5deg, #F5E9D3 7.5deg 15deg)',
          animation: 'sunburst-spin 120s linear infinite',
        }}
      />
      {/* Paper grain */}
      <div
        className="absolute inset-0 opacity-[0.07] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
      {/* Soft warm vignette: edges sink into deep rosewood-brown, centre stays lit */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 70% at 50% 46%, transparent 40%, rgb(46 14 8 / 0.35) 70%, rgb(22 5 4 / 0.82) 100%)',
        }}
      />
    </div>
  )
}
