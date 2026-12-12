import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { SyncPill } from './SyncPill'

// Frame for every inner screen: the same wood box with brass rim as the
// dashboard, a back button, the screen title and the sync pill.
export function ScreenShell({ title, subtitle, onBack, actions, children }: {
  title: string
  subtitle?: string
  onBack: () => void
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="min-h-svh p-2 sm:p-5">
      <div className="brass mx-auto max-w-6xl rounded-[14px] p-[3px]">
        <div className="wood relative min-h-[calc(100svh-1rem-6px)] rounded-[11px] px-3 pt-4 pb-24 shadow-[inset_0_14px_30px_rgb(10_2_5/0.75)] sm:min-h-[calc(100svh-2.5rem-6px)] sm:px-6 sm:pt-6 sm:pb-10">
          <header className="mb-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="brass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-transform active:translate-y-[2px]"
            >
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-poster text-2xl leading-tight text-parchment sm:text-3xl">{title}</h1>
              {subtitle && <p className="truncate text-sm text-parchment-dark/70">{subtitle}</p>}
            </div>
            <SyncPill />
            {actions && <div className="flex w-full gap-2 sm:w-auto">{actions}</div>}
          </header>
          {children}
        </div>
      </div>
    </main>
  )
}
