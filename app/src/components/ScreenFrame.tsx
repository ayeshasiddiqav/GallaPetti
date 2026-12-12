import { CornerOrnament } from './CornerOrnament'

// Ornate frame around the front page: a thin brass double line inset 16px
// with a floral ornament in each corner. Purely decorative.
const CORNERS = [
  { top: 6, left: 6, transform: 'none' },
  { top: 6, right: 6, transform: 'scaleX(-1)' },
  { bottom: 6, left: 6, transform: 'scaleY(-1)' },
  { bottom: 6, right: 6, transform: 'scale(-1, -1)' },
]

export function ScreenFrame() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
      {/* outer and inner brass lines */}
      <div className="absolute inset-4 rounded-[3px] border border-brass/45" />
      <div className="absolute inset-[21px] rounded-[2px] border border-brass/20" />
      {CORNERS.map((c, i) => (
        <CornerOrnament
          key={i}
          className="absolute h-16 w-16 text-brass-light opacity-50 sm:h-24 sm:w-24"
          style={c}
        />
      ))}
    </div>
  )
}
