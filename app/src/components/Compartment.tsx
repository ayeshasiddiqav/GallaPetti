import type { LucideIcon } from 'lucide-react'
import { BrassKnob } from './BrassKnob'
import { JaaliPattern } from './JaaliPattern'

type Props = {
  title: string
  detail: string // live one-line detail (mock for now)
  Icon: LucideIcon
  badge?: string // optional marigold badge, e.g. low stock
  highlight?: boolean // Judge Mode gets a kumkum drawer
  onOpen: () => void
}

// One compartment = a carved wooden drawer sitting in a dark slot.
// Hover / tap: the drawer slides out a little and the brass knob shines
// (CSS in index.css: .drawer, .drawer-front, .drawer-knob).
export function Compartment({ title, detail, Icon, badge, highlight = false, onOpen }: Props) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="drawer group relative block h-full w-full rounded-[12px] bg-[#120503] p-[5px] text-left shadow-[inset_0_4px_10px_rgb(0_0_0/0.85),0_1px_0_rgb(232_199_122/0.12)]"
    >
      <span
        className={`drawer-front relative flex h-full min-h-40 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[8px] px-3 pt-7 pb-4 text-center shadow-[0_3px_6px_rgb(10_2_5/0.6)] sm:min-h-44 ${
          highlight ? '' : 'wood'
        }`}
        style={
          highlight
            ? { background: 'linear-gradient(180deg, #7a0c28 0%, #5a0a1e 55%, #3a0414 100%)' }
            : undefined
        }
      >
        {/* Carved inner panel: a groove cut around the drawer front */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-[5px] shadow-[inset_0_2px_3px_rgb(15_3_5/0.75),inset_0_-1px_0_rgb(255_210_160/0.14),0_1px_0_rgb(255_210_160/0.1)]"
        />
        {/* Faint brass jaali on the drawer face */}
        <JaaliPattern className="pointer-events-none absolute top-3 left-1/2 h-[86%] w-auto -translate-x-1/2 text-brass-light opacity-[0.08]" />

        {/* Brass knob (drawer pull) */}
        <span className="absolute top-3 left-1/2 -translate-x-1/2">
          <BrassKnob size={15} className="drawer-knob" />
        </span>

        {/* Icon in a brass-ringed medallion */}
        <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-rosewood-900/80 shadow-[0_0_0_2px_var(--color-brass),inset_0_2px_6px_rgb(0_0_0/0.7)] sm:h-14 sm:w-14">
          <Icon className="text-brass-light" size={24} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <span className="relative mt-1 font-poster text-xl leading-tight text-parchment sm:text-[1.4rem]">
          {title}
        </span>
        {badge ? (
          <span className="relative rounded-full bg-marigold px-2.5 py-0.5 text-xs font-bold text-ink shadow-[0_1px_2px_rgb(0_0_0/0.4)]">
            {badge}
          </span>
        ) : (
          <span className="relative text-[0.82rem] leading-snug text-parchment-dark/80 sm:text-sm">{detail}</span>
        )}
      </span>
    </button>
  )
}
