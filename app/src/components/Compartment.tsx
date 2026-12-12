import type { LucideIcon } from 'lucide-react'
import { BrassKnob } from './BrassKnob'
import { JaaliPattern } from './JaaliPattern'

type Props = {
  title: string
  subtitle: string
  Icon: LucideIcon
  highlight?: boolean // Judge Mode gets a kumkum accent
  onOpen: () => void
}

// One compartment inside the open galla: a recessed wooden well with
// a brass knob and faint jaali line art. Presses down like a brass button.
export function Compartment({ title, subtitle, Icon, highlight = false, onOpen }: Props) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex h-full min-h-36 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-[8px] border-2 border-rosewood-500 px-3 pt-6 pb-4 text-center transition-[transform,box-shadow] duration-150 ease-weighty active:translate-y-[3px] sm:min-h-44"
      style={{
        // Deep well: dark at the top edge (wall shadow), warm wood below.
        background: highlight
          ? 'linear-gradient(180deg, #3a0414 0%, #6a0a22 40%, #4a0618 100%)'
          : 'linear-gradient(180deg, #1f0c07 0%, #4a1c12 30%, #5a2318 100%)',
        boxShadow:
          'inset 0 10px 18px rgb(18 3 8 / 0.75), inset 0 -2px 0 rgb(255 210 160 / 0.08), 0 2px 0 rgb(232 199 122 / 0.15)',
      }}
    >
      {/* faint jaali on the compartment lid area */}
      <JaaliPattern className="pointer-events-none absolute top-2 left-1/2 h-[88%] w-auto -translate-x-1/2 text-brass-light opacity-[0.09] transition-opacity group-hover:opacity-[0.16]" />

      {/* brass knob at the top, like a drawer pull */}
      <span className="absolute top-2.5 left-1/2 -translate-x-1/2">
        <BrassKnob size={14} />
      </span>

      <Icon className="relative text-brass-light" size={34} strokeWidth={1.6} aria-hidden="true" />
      <span className="relative font-poster text-xl leading-tight text-parchment sm:text-2xl">{title}</span>
      <span className="relative text-sm text-parchment-dark/75">{subtitle}</span>
    </button>
  )
}
