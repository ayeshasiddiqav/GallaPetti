import { Minus, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CustomerPicker } from '../components/CustomerPicker'
import { ScreenShell } from '../components/ScreenShell'
import { Loading, Paper, PrimaryButton, Segmented, TextInput } from '../components/ui'
import { LedgerError, saveSale } from '../db/actions'
import { useLedger } from '../db/useLedger'
import { formatMoney } from '../lib/formatMoney'
import { checkStock, getAllBalances, getAllStock } from '../lib/ledger'
import type { Nav } from '../lib/routes'
import { useToast } from '../lib/toastContext'

type Line = { productId: string; qty: number }

// Billing: pick a customer, add items with quantities, save as credit (udhaar) or cash.
// Selling more than the stock is blocked here AND again inside the save transaction.
export function BillingScreen({ nav, customerId }: { nav: Nav; customerId?: string }) {
  const data = useLedger()
  const toast = useToast()
  const [mode, setMode] = useState<'credit' | 'cash'>('credit')
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(customerId ?? null)
  const [lines, setLines] = useState<Line[]>([])
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const products = useMemo(() => data?.products ?? [], [data])
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const stock = useMemo(() => (data ? getAllStock(data.entries) : new Map<string, number>()), [data])
  const balances = useMemo(() => (data ? getAllBalances(data.entries) : new Map<string, number>()), [data])

  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    return products.filter((p) => p.name.toLowerCase().includes(s) || p.name_kn.includes(s) || p.category.toLowerCase().includes(s)).slice(0, 8)
  }, [products, q])

  // Stock problems per product for the current bill ("Only X kg in stock").
  const problems = useMemo(() => {
    if (!data) return new Map<string, string>()
    const items = lines.map((l) => ({ product_id: l.productId, qty: l.qty, unit_price: byId.get(l.productId)?.price ?? 0 }))
    return new Map(checkStock(data.entries, products, items).map((p) => [p.productId, p.message]))
  }, [data, lines, products, byId])

  const total = lines.reduce((s, l) => s + l.qty * (byId.get(l.productId)?.price ?? 0), 0)
  const customer = data?.customers.find((c) => c.id === selectedCustomer)
  const newBalance = (balances.get(selectedCustomer ?? '') ?? 0) + (mode === 'credit' ? total : 0)
  const overLimit = mode === 'credit' && customer && customer.credit_limit > 0 && newBalance > customer.credit_limit
  const badQty = lines.some((l) => !Number.isInteger(l.qty) || l.qty <= 0)
  const canSave = lines.length > 0 && problems.size === 0 && !badQty && (mode === 'cash' || !!selectedCustomer) && !saving

  function addProduct(id: string) {
    setError(null)
    setLines((ls) => (ls.some((l) => l.productId === id) ? ls.map((l) => (l.productId === id ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { productId: id, qty: 1 }]))
    setQ('')
  }
  const setQty = (id: string, qty: number) => setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, qty: Math.max(0, qty) } : l)))
  const remove = (id: string) => setLines((ls) => ls.filter((l) => l.productId !== id))

  async function save() {
    setError(null)
    setSaving(true)
    try {
      const res = await saveSale({ mode, customerId: selectedCustomer, items: lines })
      const who = customer ? customer.name : 'cash customer'
      let msg = `Saved ${formatMoney(res.entry.amount)} ${mode === 'credit' ? `udhaar for ${who}` : 'cash sale'}`
      if (res.lowStock.length) msg += `. Low stock: ${res.lowStock.map((x) => `${x.name} (${x.stock} ${x.unit} left)`).join(', ')}`
      toast(msg)
      if (mode === 'credit' && selectedCustomer) nav.finish({ name: 'customer', id: selectedCustomer })
      else setLines([])
    } catch (e) {
      setError(e instanceof LedgerError ? e.message : 'Could not save the bill. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ScreenShell title="New bill" subtitle="Pick items · stock is checked as you go" onBack={nav.back}>
      {!data ? (
        <Loading />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          {/* Left: who + what */}
          <div className="min-w-0 space-y-4">
            <Segmented
              label="Payment type"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'credit', label: 'Credit (udhaar)' },
                { value: 'cash', label: 'Cash paid now' },
              ]}
            />
            <div>
              <h2 className="mb-2 font-poster text-lg text-brass-light">Customer</h2>
              <CustomerPicker customers={data.customers} balances={balances} selectedId={selectedCustomer} onSelect={setSelectedCustomer} optional={mode === 'cash'} />
            </div>
            <div>
              <h2 className="mb-2 font-poster text-lg text-brass-light">Add items</h2>
              <div className="relative">
                <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink/40" aria-hidden="true" />
                <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type an item, e.g. sugar, dal, oil" className="pl-10" aria-label="Search items" />
              </div>
              {results.length > 0 && (
                <ul className="mt-2 overflow-hidden rounded-[10px] bg-parchment text-ink">
                  {results.map((p) => {
                    const left = stock.get(p.id) ?? 0
                    return (
                      <li key={p.id} className="border-b border-parchment-dark last:border-b-0">
                        <button type="button" disabled={left <= 0} onClick={() => addProduct(p.id)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-parchment-dark/50 disabled:opacity-50">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{p.name}</span>
                            <span className="block text-xs text-ink/55">{formatMoney(p.price)} / {p.unit}</span>
                          </span>
                          <span className={`text-sm font-semibold ${left <= p.low_stock_threshold ? 'text-copper' : 'text-ink/60'}`}>{left <= 0 ? 'Out of stock' : `${left} ${p.unit} left`}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Right: the bill */}
          <Paper className="min-w-0 self-start p-4">
            <h2 className="mb-2 font-poster text-xl">Bill</h2>
            {lines.length === 0 ? (
              <p className="py-6 text-center text-ink/55">No items yet. Search on the left to add.</p>
            ) : (
              <ul className="divide-y divide-parchment-dark">
                {lines.map((l) => {
                  const p = byId.get(l.productId)!
                  const problem = problems.get(l.productId)
                  return (
                    <li key={l.productId} className="py-3">
                      {/* Row 1: item name + price. Row 2 (phone) / same row (laptop): qty, line total, remove */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                        <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
                          <div className="truncate font-semibold">{p.name}</div>
                          <div className="text-xs text-ink/55">{formatMoney(p.price)} / {p.unit}</div>
                        </div>
                        <div className="flex items-center rounded-[10px] border-2 border-parchment-dark">
                          <button type="button" onClick={() => setQty(l.productId, l.qty - 1)} aria-label={`Less ${p.name}`} className="flex h-10 w-10 items-center justify-center"><Minus size={16} aria-hidden="true" /></button>
                          <input
                            value={l.qty || ''}
                            onChange={(e) => setQty(l.productId, Number(e.target.value.replace(/\D/g, '') || 0))}
                            inputMode="numeric"
                            aria-label={`Quantity of ${p.name}`}
                            className="money h-10 w-12 bg-transparent text-center font-bold focus:outline-none"
                          />
                          <button type="button" onClick={() => setQty(l.productId, l.qty + 1)} aria-label={`More ${p.name}`} className="flex h-10 w-10 items-center justify-center"><Plus size={16} aria-hidden="true" /></button>
                        </div>
                        <div className="money ml-auto w-20 text-right font-bold">{formatMoney(l.qty * p.price)}</div>
                        <button type="button" onClick={() => remove(l.productId)} aria-label={`Remove ${p.name}`} className="flex h-10 w-9 items-center justify-center text-ink/45 hover:text-kumkum"><Trash2 size={17} aria-hidden="true" /></button>
                      </div>
                      {problem && <p role="alert" className="mt-1 text-sm font-semibold text-kumkum">{problem}</p>}
                      {!problem && l.qty <= 0 && <p className="mt-1 text-sm font-semibold text-kumkum">Enter a quantity</p>}
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="mt-3 flex items-baseline justify-between border-t-2 border-ink/80 pt-3">
              <span className="font-semibold">Total</span>
              <span className="money text-3xl font-bold">{formatMoney(total)}</span>
            </div>
            {mode === 'credit' && customer && (
              <p className={`mt-1 text-right text-sm ${overLimit ? 'font-semibold text-kumkum' : 'text-ink/60'}`}>
                New balance {formatMoney(newBalance)}
                {overLimit && ` · over credit limit ${formatMoney(customer.credit_limit)}`}
              </p>
            )}
            {mode === 'credit' && !selectedCustomer && <p className="mt-1 text-right text-sm text-ink/60">Pick a customer for udhaar</p>}
            {error && <p role="alert" className="mt-3 rounded-[8px] bg-kumkum px-3 py-2 font-semibold text-parchment">{error}</p>}
            <PrimaryButton onClick={() => void save()} disabled={!canSave} className="mt-4 w-full">
              {mode === 'credit' ? 'Save credit sale' : 'Save cash sale'}
            </PrimaryButton>
          </Paper>
        </div>
      )}
    </ScreenShell>
  )
}
