import { Eye, EyeOff, IndianRupee, Receipt } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ScreenShell } from '../components/ScreenShell'
import { BrassButton, Loading, PrimaryButton } from '../components/ui'
import { useLedger } from '../db/useLedger'
import { formatMoney } from '../lib/formatMoney'
import { maskPhone } from '../lib/format'
import { customerHistory } from '../lib/ledger'
import type { Nav } from '../lib/routes'
import { formatDateTime } from '../lib/time'

// One customer's khata page: balance, credit limit and every entry with the running balance.
export function CustomerScreen({ id, nav }: { id: string; nav: Nav }) {
  const data = useLedger()
  const [showPhone, setShowPhone] = useState(false)

  const customer = data?.customers.find((c) => c.id === id)
  const names = useMemo(() => new Map((data?.products ?? []).map((p) => [p.id, p])), [data])
  const rows = useMemo(() => (data ? customerHistory(data.entries, id) : []), [data, id])
  const balance = rows.at(-1)?.balanceAfter ?? 0

  if (!data) return <ScreenShell title="Customer" onBack={nav.back}><Loading /></ScreenShell>
  if (!customer) return <ScreenShell title="Customer not found" onBack={nav.back}><p className="text-parchment">This customer does not exist on this phone.</p></ScreenShell>

  const limitUsed = customer.credit_limit > 0 ? Math.min(100, Math.round((Math.max(0, balance) / customer.credit_limit) * 100)) : 0

  return (
    <ScreenShell title={customer.name} subtitle={customer.area} onBack={nav.back}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        {/* Summary card */}
        <section className="brass self-start rounded-[12px] p-[3px]">
          <div className="rounded-[10px] bg-rosewood-900 p-4 shadow-[inset_0_4px_12px_rgb(0_0_0/0.6)]">
            <div className="rounded-[8px] bg-parchment p-4 text-ink">
              <div className="text-xs font-semibold tracking-wide text-ink/60 uppercase">{balance >= 0 ? 'Balance due' : 'Advance paid'}</div>
              <div className={`money mt-1 text-4xl font-bold ${balance > 0 ? 'text-kumkum' : 'text-peacock'}`}>{formatMoney(Math.abs(balance))}</div>
              <div className="mt-3 text-sm text-ink/70">
                Credit limit <span className="money font-semibold">{formatMoney(customer.credit_limit)}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-parchment-dark">
                <div className={`h-full rounded-full ${limitUsed >= 90 ? 'bg-kumkum' : 'bg-marigold'}`} style={{ width: `${limitUsed}%` }} />
              </div>
              <div className="mt-3 flex items-center gap-2 text-sm text-ink/70">
                <span className="money">{showPhone ? customer.phone || '—' : maskPhone(customer.phone)}</span>
                {customer.phone && (
                  <button type="button" onClick={() => setShowPhone((v) => !v)} className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-copper hover:bg-parchment-dark" aria-label={showPhone ? 'Hide phone number' : 'Show phone number'}>
                    {showPhone ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                    {showPhone ? 'Hide' : 'Show'}
                  </button>
                )}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <PrimaryButton onClick={() => nav.go({ name: 'billing', customerId: id })}>
                <Receipt size={18} aria-hidden="true" /> New bill
              </PrimaryButton>
              <BrassButton onClick={() => nav.go({ name: 'payment', customerId: id })} className="min-h-12">
                <IndianRupee size={18} aria-hidden="true" /> Payment
              </BrassButton>
            </div>
          </div>
        </section>

        {/* Entry history, newest first */}
        <section aria-label="Entry history" className="ledger-paper min-w-0 overflow-hidden rounded-[10px] text-ink shadow-[0_10px_24px_rgb(10_2_5/0.55)]">
          <div className="flex items-center justify-between border-b-2 border-parchment-dark px-4 pt-4 pb-3">
            <h2 className="font-poster text-xl">Khata entries</h2>
            <span className="text-sm text-ink/55">{rows.length} entries</span>
          </div>
          <ul>
            {[...rows].reverse().map(({ entry: e, change, balanceAfter }) => (
              <li key={e.txn_id} className="flex gap-3 border-b border-parchment-dark/80 py-3 pr-4 pl-3 last:border-b-0">
                <div className="min-w-0 flex-1 pl-12">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold">{e.type === 'credit_sale' ? 'Credit sale' : `Payment · ${e.payment_mode === 'upi' ? 'UPI' : 'Cash'}`}</span>
                    {e.sync_status === 'pending' && <span className="rounded-full bg-marigold/20 px-2 py-0.5 text-[0.68rem] font-bold text-copper">Pending sync</span>}
                  </div>
                  <div className="text-xs text-ink/50">{formatDateTime(e.created_at)}</div>
                  {e.items.length > 0 && (
                    <div className="mt-0.5 text-sm text-ink/65">
                      {e.items.map((i) => `${names.get(i.product_id)?.name ?? 'Item'} × ${i.qty}`).join(', ')}
                    </div>
                  )}
                  {e.note && <div className="mt-0.5 text-sm text-ink/50 italic">{e.note}</div>}
                </div>
                <div className="shrink-0 text-right">
                  <div className={`money font-bold ${change > 0 ? 'text-kumkum' : 'text-peacock'}`}>
                    {change > 0 ? '+' : '−'}
                    {formatMoney(Math.abs(change))}
                  </div>
                  <div className="money text-xs text-ink/50">bal {formatMoney(balanceAfter)}</div>
                </div>
              </li>
            ))}
            {rows.length === 0 && <li className="px-4 py-8 text-center text-ink/60">No entries yet. Start with a new bill.</li>}
          </ul>
        </section>
      </div>
    </ScreenShell>
  )
}
