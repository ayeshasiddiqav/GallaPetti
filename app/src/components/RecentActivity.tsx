import { ArrowDownLeft, ArrowUpRight, Banknote, PackagePlus } from 'lucide-react'
import type { Customer, Entry, Product } from '../db/types'
import { formatMoney } from '../lib/formatMoney'
import { relativeTime } from '../lib/time'

const LOOK = {
  credit_sale: { Icon: ArrowUpRight, color: 'text-kumkum', bg: 'bg-kumkum/10', tag: 'Udhaar' },
  payment: { Icon: ArrowDownLeft, color: 'text-peacock', bg: 'bg-peacock/10', tag: 'Paid' },
  cash_sale: { Icon: Banknote, color: 'text-ink', bg: 'bg-ink/10', tag: 'Cash sale' },
  stock_in: { Icon: PackagePlus, color: 'text-copper', bg: 'bg-copper/10', tag: 'Stock in' },
  stock_adjust: { Icon: PackagePlus, color: 'text-copper', bg: 'bg-copper/10', tag: 'Adjusted' },
  opening_balance: { Icon: Banknote, color: 'text-kumkum', bg: 'bg-kumkum/10', tag: 'Old due' },
} as const

// "Recent activity" on ruled ledger paper: the newest entries from the ledger.
export function RecentActivity({ entries, customers, products, onOpenCustomer }: {
  entries: Entry[] // newest first, already limited
  customers: Map<string, Customer>
  products: Map<string, Product>
  onOpenCustomer: (id: string) => void
}) {
  const itemsText = (e: Entry) => e.items.map((i) => `${products.get(i.product_id)?.name ?? 'Item'} × ${Math.abs(i.qty)}`).join(', ')

  return (
    <section aria-label="Recent activity" className="ledger-paper rounded-[10px] text-ink shadow-[0_10px_24px_rgb(10_2_5/0.55)]">
      <div className="border-b-2 border-parchment-dark px-4 pt-4 pb-3 sm:px-5">
        <h2 className="font-poster text-xl">Recent activity</h2>
      </div>
      <ul>
        {entries.map((e) => {
          const look = LOOK[e.type]
          const customer = e.customer_id ? customers.get(e.customer_id) : undefined
          const title = customer?.name ?? (e.type === 'cash_sale' ? 'Walk-in customer' : products.get(e.items[0]?.product_id ?? '')?.name ?? 'Stock')
          const detail = e.type === 'payment' ? (e.note ?? (e.payment_mode === 'upi' ? 'UPI payment' : 'Cash payment')) : e.type === 'stock_adjust' ? `${e.note ?? ''}` : itemsText(e)
          const signedQty = e.items[0]?.qty ?? 0 // stock rows: + in, − adjusted out
          const content = (
            <>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${look.bg} ${look.color}`}>
                <look.Icon size={16} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 pl-2">
                <span className="flex items-baseline gap-2">
                  <span className="truncate font-semibold">{title}</span>
                  <span className="shrink-0 text-xs text-ink/50">{relativeTime(e.created_at)}</span>
                </span>
                <span className="block truncate text-sm text-ink/60">{detail}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`money block font-bold ${look.color}`}>
                  {e.type === 'stock_in' || e.type === 'stock_adjust'
                    ? `${signedQty > 0 ? '+' : ''}${signedQty}`
                    : `${e.type === 'payment' ? '+' : ''}${formatMoney(e.amount)}`}
                </span>
                <span className="block text-[0.7rem] font-semibold tracking-wide text-ink/50 uppercase">
                  {look.tag}
                  {e.sync_status === 'pending' && ' · pending'}
                </span>
              </span>
            </>
          )
          return (
            <li key={e.txn_id} className="border-b border-parchment-dark/80 last:border-b-0">
              {customer ? (
                <button type="button" onClick={() => onOpenCustomer(customer.id)} className="flex w-full items-center gap-3 py-3 pr-4 pl-3 text-left hover:bg-parchment-dark/40 sm:pr-5">
                  {content}
                </button>
              ) : (
                <div className="flex items-center gap-3 py-3 pr-4 pl-3 sm:pr-5">{content}</div>
              )}
            </li>
          )
        })}
        {entries.length === 0 && <li className="px-5 py-6 text-center text-ink/60">Nothing yet today.</li>}
      </ul>
    </section>
  )
}
