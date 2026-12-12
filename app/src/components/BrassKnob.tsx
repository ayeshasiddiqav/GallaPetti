// A small round polished-brass knob (like on a drawer).
export function BrassKnob({ size = 14 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block rounded-full"
      style={{
        width: size,
        height: size,
        background: 'radial-gradient(circle at 35% 30%, #FFF1C8 0%, #E8C77A 22%, #C28840 50%, #6E4416 85%)',
        boxShadow: '0 2px 3px rgb(18 3 8 / 0.7), inset 0 -1px 1px rgb(60 30 5 / 0.6)',
      }}
    />
  )
}
