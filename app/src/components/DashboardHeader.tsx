import { Lock, Store } from 'lucide-react'
import { formatToday } from '../lib/formatDate'
import { MOCK_SHOP_NAME } from '../lib/mockData'
import { SyncPill } from './SyncPill'

// Top of the open box: small wordmark, shop name (mock), today's date, sync pill.
export function DashboardHeader({ onClose }: { onClose: () => void }) {
  return (
    <header className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mb-6">
      {/* Phone: wordmark + controls on row 1, shop name + date on row 2. Laptop: one row (CSS order). */}
      <p className="poster-title text-[1.7rem] [text-shadow:1px_1px_0_var(--color-ink),2px_2px_0_var(--color-ink),3px_3px_0_var(--color-kumkum)] sm:text-[2.1rem]">
        Galla Petti
      </p>
      <span className="hidden h-9 w-px bg-brass/40 sm:order-2 sm:block" aria-hidden="true" />
      <div className="order-3 w-full min-w-0 sm:order-2 sm:w-auto">
        <p className="flex items-center gap-1.5 font-poster text-lg leading-tight text-parchment sm:text-xl">
          <Store size={17} className="shrink-0 text-brass-light" aria-hidden="true" />
          <span className="truncate">{MOCK_SHOP_NAME}</span>
        </p>
        <p className="mt-0.5 text-sm text-parchment-dark/70">{formatToday()}</p>
      </div>

      <div className="order-2 ml-auto flex shrink-0 items-center gap-2 sm:order-3">
        <SyncPill />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the galla"
          title="Close the galla"
          className="brass flex h-10 w-10 items-center justify-center rounded-full text-ink transition-transform active:translate-y-[2px]"
        >
          <Lock size={17} aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
