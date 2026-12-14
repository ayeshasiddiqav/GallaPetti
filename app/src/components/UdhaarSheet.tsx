import { Minus, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { saveCreditAmount, saveSale } from '../db/actions'
import type { Customer, LineItem } from '../db/types'
import type { LedgerData } from '../db/useLedger'
import { errorText } from '../lib/errorText'
import { formatMoney } from '../lib/formatMoney'
import { gstTotals } from '../lib/gst'
import { checkStock, getAllStock } from '../lib/ledger'
import { normalize } from '../lib/search'
import { useToast } from '../lib/toastContext'
import { Button, Choice, ErrorLine, Field, Input, NumberInput } from './plain'
import { Sheet } from './Sheet'
import { useDisplayName } from '../lib/useDisplayName'

// Add udhaar (credit). Two ways:
//  - "Amount only": just the rupees and an optional note.
//  - "With items": pick items from stock; total is worked out; stock goes down;
//    blocked if there is not enough stock.
export function UdhaarSheet({ open, customer, data, onClose }: { open: boolean; customer: Customer; data: LedgerData; onClose: () => void }) {
  const { t } = useTranslation()
  const dn = useDisplayName()
  return (
    <Sheet open={open} title={t('udhaar.title', { name: dn(customer) })} onClose={onClose}>
      {open && <Body customer={customer} data={data} onDone={onClose} />}
    </Sheet>
  )
}

function Body({ customer, data, onDone }: { customer: Customer; data: LedgerData; onDone: () => void }) {
  const { t } = useTranslation()
  const dn = useDisplayName()
  const toast = useToast()
  const [tab, setTab] = useState<'amount' | 'items'>('amount')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState<{ productId: string; qty: number }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const stock = useMemo(() => getAllStock(data.entries), [data.entries])
  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products])
  const lines: LineItem[] = cart.map((c) => ({ product_id: c.productId, qty: c.qty, unit_price: byId.get(c.productId)?.price ?? 0 }))
  const problems = new Map(checkStock(data.entries, data.products, lines.filter((l) => l.qty > 0)).map((p) => [p.productId, p.available]))
  // Subtotal + CGST + SGST = Total (this total is what gets saved)
  const gst = gstTotals(lines.map((l) => ({ ...l, gst_rate: data.gstRates[l.product_id] ?? 0 })))
  const total = gst.total
  const results = data.products
    .filter((p) => !q || normalize(p.name).includes(normalize(q)) || normalize(p.name_kn).includes(normalize(q)))
    .filter((p) => !cart.some((c) => c.productId === p.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 6)

  const setQty = (productId: string, qty: number) => setCart((c) => c.map((x) => (x.productId === productId ? { ...x, qty: Math.max(0, qty) } : x)))

  async function save() {
    setSaving(true)
    setError(null)
    try {
      if (tab === 'amount') {
        const e = await saveCreditAmount({ customerId: customer.id, amount: Number(amount || 0), note })
        toast(t('udhaar.saved', { amount: formatMoney(e.amount), name: dn(customer) }))
      } else {
        const res = await saveSale({ mode: 'credit', withGst: true, customerId: customer.id, items: cart.filter((c) => c.qty > 0) })
        let msg = t('udhaar.saved', { amount: formatMoney(res.entry.amount), name: dn(customer) })
        if (res.lowStock.length) msg += ' · ' + t('udhaar.low_stock', { items: res.lowStock.map((x) => `${x.name} (${x.stock})`).join(', ') })
        toast(msg)
      }
      onDone()
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setSaving(false)
    }
  }

  const canSave = tab === 'amount' ? Number(amount) > 0 : cart.some((c) => c.qty > 0) && problems.size === 0 && cart.every((c) => c.qty > 0)
  const saveAmount = tab === 'amount' ? Number(amount || 0) : total

  return (
    <div className="grid gap-4">
      <Choice
        label={t('cust.udhaar')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'amount', label: t('udhaar.tab_amount') },
          { value: 'items', label: t('udhaar.tab_items') },
        ]}
      />

      {tab === 'amount' ? (
        <>
          <Field label={t('udhaar.amount')}>
            <NumberInput value={amount} onChange={setAmount} placeholder="0" autoFocus className="h-16 text-3xl font-bold" />
          </Field>
          <Field label={t('udhaar.note')}>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('udhaar.note_ph')} />
          </Field>
        </>
      ) : data.products.length === 0 ? (
        <p className="rounded-xl bg-parchment-dark/50 p-4 text-center">{t('udhaar.no_items')}</p>
      ) : (
        <>
          <label className="relative block">
            <span className="sr-only">{t('udhaar.search_items')}</span>
            <Search size={22} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink/45" aria-hidden="true" />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('udhaar.search_items')} className="pl-12" autoComplete="off" />
          </label>
          {results.length > 0 && (
            <ul className="grid gap-2">
              {results.map((p) => {
                const left = stock.get(p.id) ?? 0
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={left <= 0}
                      onClick={() => {
                        setCart((c) => [...c, { productId: p.id, qty: 1 }])
                        setQ('')
                      }}
                      className="flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-parchment-dark bg-cream px-4 text-left disabled:opacity-45"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        <span className="money text-[15px] text-ink/60">{formatMoney(p.price)}</span>
                      </span>
                      <span className={`text-[15px] font-semibold ${left <= p.low_stock_threshold ? 'text-copper' : 'text-ink/60'}`}>{left <= 0 ? t('udhaar.out') : t('udhaar.left', { n: left })}</span>
                      <Plus size={22} className="text-rosewood-700" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="rounded-xl border-2 border-dashed border-parchment-dark p-3">
            {cart.length === 0 ? (
              <p className="py-2 text-center text-ink/55">{t('udhaar.pick')}</p>
            ) : (
              <ul className="grid gap-3">
                {cart.map((c) => {
                  const p = byId.get(c.productId)!
                  const available = problems.get(c.productId)
                  return (
                    <li key={c.productId}>
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-lg font-semibold">{p.name}</span>
                        <span className="money font-bold">{formatMoney(c.qty * p.price)}</span>
                        <button type="button" aria-label={t('udhaar.remove', { name: p.name })} onClick={() => setCart((x) => x.filter((y) => y.productId !== c.productId))} className="flex h-12 w-10 items-center justify-center text-ink/50">
                          <X size={22} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <button type="button" aria-label={t('udhaar.less', { name: p.name })} onClick={() => setQty(c.productId, c.qty - 1)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-parchment-dark bg-cream">
                          <Minus size={22} aria-hidden="true" />
                        </button>
                        <div className="w-24 shrink-0">
                          <NumberInput aria-label={t('udhaar.qty_of', { name: p.name })} value={String(c.qty || '')} onChange={(v) => setQty(c.productId, Number(v || 0))} maxDigits={4} className="text-center text-xl font-bold" />
                        </div>
                        <button type="button" aria-label={t('udhaar.more', { name: p.name })} onClick={() => setQty(c.productId, c.qty + 1)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-parchment-dark bg-cream">
                          <Plus size={22} aria-hidden="true" />
                        </button>
                        <span className="money ml-1 text-ink/60">× {formatMoney(p.price)}</span>
                      </div>
                      {available !== undefined && <p className="mt-1 font-semibold text-kumkum">{available <= 0 ? t('udhaar.out') : t('udhaar.only_left', { n: available })}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <div className="grid gap-1 border-t-2 border-ink/70 pt-2 text-ink/70">
            {[
              ['udhaar.subtotal', gst.subtotal],
              ['udhaar.cgst', gst.cgst],
              ['udhaar.sgst', gst.sgst],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <span>{t(k as string)}</span>
                <span className="money">{formatMoney(v as number)}</span>
              </div>
            ))}
          </div>
          <div className="flex items-baseline justify-between border-t-2 border-ink/70 pt-2">
            <span className="text-lg font-bold">{t('udhaar.total')}</span>
            <span className="money font-poster text-3xl font-normal">{formatMoney(total)}</span>
          </div>
        </>
      )}

      <ErrorLine text={error} />
      <Button disabled={!canSave || saving} onClick={() => void save()} className="min-h-14 text-lg">
        {saving ? t('common.saving') : t('udhaar.save', { amount: formatMoney(saveAmount) })}
      </Button>
    </div>
  )
}
