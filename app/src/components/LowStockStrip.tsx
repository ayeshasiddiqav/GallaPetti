import { CircleCheck, TriangleAlert } from 'lucide-react'
import type { LowStockItem } from '../lib/ledger'

// Items at or below their low-stock alert level (computed from entries).
// Phone: a strip you swipe sideways. Laptop: a 2×2 grid beside the activity list.
export function LowStockStrip({ items, onOpen }: { items: LowStockItem[]; onOpen: () => void }) {
  return (
    <section aria-label="Low stock" className="brass rounded-[12px] p-[3px]">
      <div className="h-full rounded-[10px] bg-rosewood-900 p-3 shadow-[inset_0_4px_12px_rgb(0_0_0/0.6)] sm:p-4">
        <div className="mb-3 flex items-center gap-2 px-1">
          <TriangleAlert size={18} className="text-marigold" aria-hidden="true" />
          <h2 className="font-poster text-xl text-parchment">Low stock</h2>
          <span className="rounded-full bg-marigold px-2 py-0.5 text-xs font-bold text-ink">{items.length}</span>
          <button type="button" onClick={onOpen} className="ml-auto text-sm font-semibold text-brass-light hover:underline">
            Open stock
          </button>
        </div>
        {items.length === 0 ? (
          <p className="flex items-center gap-2 px-1 py-3 text-parchment-dark">
            <CircleCheck size={18} className="text-jade" aria-hidden="true" /> All items are above their alert level.
          </p>
        ) : (
          <ul className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
            {items.slice(0, 6).map(({ product: p, stock }) => {
              const pct = Math.min(100, Math.round((Math.max(0, stock) / Math.max(1, p.low_stock_threshold)) * 100))
              return (
                <li key={p.id} className="w-40 shrink-0 snap-start lg:w-auto">
                  <button type="button" onClick={onOpen} className="block h-full w-full rounded-[8px] bg-parchment p-3 text-left text-ink shadow-[0_2px_0_var(--color-parchment-dark)]">
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    <span className="mt-1 block text-lg font-bold text-copper">
                      <span className="money">{stock}</span> <span className="text-sm font-medium text-ink/60">{p.unit} left</span>
                    </span>
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-parchment-dark">
                      <span className="block h-full rounded-full bg-marigold" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="mt-1 block text-xs text-ink/50">Alert at {p.low_stock_threshold}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
