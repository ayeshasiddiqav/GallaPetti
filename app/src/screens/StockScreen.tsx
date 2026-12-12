import { ChevronDown, PackagePlus, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ScreenShell } from '../components/ScreenShell'
import { BrassButton, Field, Loading, Paper, PrimaryButton, Segmented, TextInput } from '../components/ui'
import { LedgerError, saveStockAdjust, saveStockIn, setLowStockThreshold } from '../db/actions'
import type { Product } from '../db/types'
import { useLedger } from '../db/useLedger'
import { formatMoney } from '../lib/formatMoney'
import { getAllStock } from '../lib/ledger'
import type { Nav } from '../lib/routes'
import { useToast } from '../lib/toastContext'

// Stock: every item with its computed stock, low-stock badges,
// and tools to record stock in, adjust stock and change the alert level.
export function StockScreen({ nav }: { nav: Nav }) {
  const data = useLedger()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'low'>('all')
  const [openId, setOpenId] = useState<string | null>(null)

  const stock = useMemo(() => (data ? getAllStock(data.entries) : new Map<string, number>()), [data])
  const isLow = (p: Product) => (stock.get(p.id) ?? 0) <= p.low_stock_threshold
  const lowCount = (data?.products ?? []).filter(isLow).length

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (data?.products ?? [])
      .filter((p) => (filter === 'low' ? (stock.get(p.id) ?? 0) <= p.low_stock_threshold : true))
      .filter((p) => !s || p.name.toLowerCase().includes(s) || p.category.toLowerCase().includes(s) || p.name_kn.includes(s))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
  }, [data, q, filter, stock])

  return (
    <ScreenShell title="Stock" subtitle={data ? `${data.products.length} items · ${lowCount} low` : undefined} onBack={nav.back}>
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink/40" aria-hidden="true" />
              <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search item or category" className="pl-10" aria-label="Search stock" />
            </div>
            <Segmented label="Show" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All items' }, { value: 'low', label: `Low stock (${lowCount})` }]} />
          </div>

          <ul className="space-y-2">
            {list.map((p) => {
              const left = stock.get(p.id) ?? 0
              const low = left <= p.low_stock_threshold
              const open = openId === p.id
              return (
                <li key={p.id}>
                  <Paper className={`overflow-hidden ${low ? 'ring-2 ring-marigold' : ''}`}>
                    <button type="button" onClick={() => setOpenId(open ? null : p.id)} aria-expanded={open} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        <span className="block truncate text-sm text-ink/55">
                          <span className="font-kannada">{p.name_kn}</span> · {p.category} · {formatMoney(p.price)}/{p.unit}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`money block text-xl font-bold ${low ? 'text-copper' : 'text-ink'}`}>
                          {left} <span className="text-sm font-medium text-ink/55">{p.unit}</span>
                        </span>
                        {low ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-marigold px-2 py-0.5 text-[0.68rem] font-bold text-ink">
                            <TriangleAlert size={11} aria-hidden="true" /> Low · alert at {p.low_stock_threshold}
                          </span>
                        ) : (
                          <span className="block text-xs text-ink/50">alert at {p.low_stock_threshold}</span>
                        )}
                      </span>
                      <ChevronDown size={18} className={`shrink-0 text-ink/40 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    {open && <StockTools product={p} stock={left} />}
                  </Paper>
                </li>
              )
            })}
            {list.length === 0 && <li className="py-8 text-center text-parchment-dark/70">No items match.</li>}
          </ul>
        </>
      )}
    </ScreenShell>
  )
}

// The panel that opens under an item.
function StockTools({ product: p, stock }: { product: Product; stock: number }) {
  const toast = useToast()
  const [tool, setTool] = useState<'in' | 'adjust' | 'alert'>('in')
  const [qty, setQty] = useState('')
  const [cost, setCost] = useState('')
  const [direction, setDirection] = useState<'remove' | 'add'>('remove')
  const [reason, setReason] = useState('')
  const [threshold, setThreshold] = useState(String(p.low_stock_threshold))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<string>) {
    setError(null)
    setBusy(true)
    try {
      toast(await action())
      setQty('')
      setCost('')
      setReason('')
    } catch (e) {
      setError(e instanceof LedgerError ? e.message : 'Could not save. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const n = Number(qty || 0)

  return (
    <div className="border-t-2 border-parchment-dark bg-parchment-dark/30 px-4 py-4">
      <Segmented
        label="Stock tool"
        value={tool}
        onChange={(v) => {
          setTool(v)
          setError(null)
        }}
        options={[
          { value: 'in', label: 'Stock in' },
          { value: 'adjust', label: 'Adjust' },
          { value: 'alert', label: 'Alert level' },
        ]}
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {tool === 'in' && (
          <>
            <Field onPaper label={`Quantity received (${p.unit})`}>
              <TextInput value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" />
            </Field>
            <Field onPaper label="Cost per unit (₹)" hint="Optional: purchase price">
              <TextInput value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" />
            </Field>
            <PrimaryButton
              disabled={busy || n <= 0}
              className="sm:col-span-2"
              onClick={() =>
                void run(async () => {
                  await saveStockIn({ productId: p.id, qty: n, unitCost: Number(cost || 0) })
                  return `${p.name}: +${n} ${p.unit} added (now ${stock + n})`
                })
              }
            >
              <PackagePlus size={18} aria-hidden="true" /> Add {n > 0 ? `${n} ${p.unit}` : 'stock'}
            </PrimaryButton>
          </>
        )}

        {tool === 'adjust' && (
          <>
            <div className="sm:col-span-2">
              <Segmented label="Direction" value={direction} onChange={setDirection} options={[{ value: 'remove', label: '− Remove (damaged, lost)' }, { value: 'add', label: '+ Add (recount)' }]} />
            </div>
            <Field onPaper label={`Quantity (${p.unit})`} hint={`Now ${stock} ${p.unit}`}>
              <TextInput value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" />
            </Field>
            <Field onPaper label="Reason">
              <TextInput value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. packets torn" />
            </Field>
            <BrassButton
              disabled={busy || n <= 0 || !reason.trim()}
              className="min-h-12 sm:col-span-2"
              onClick={() =>
                void run(async () => {
                  const delta = direction === 'remove' ? -n : n
                  await saveStockAdjust({ productId: p.id, delta, reason })
                  return `${p.name}: ${delta > 0 ? '+' : ''}${delta} ${p.unit} (now ${stock + delta})`
                })
              }
            >
              <SlidersHorizontal size={18} aria-hidden="true" /> Save adjustment
            </BrassButton>
          </>
        )}

        {tool === 'alert' && (
          <>
            <Field onPaper label={`Warn me when stock is at or below (${p.unit})`}>
              <TextInput value={threshold} onChange={(e) => setThreshold(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
            </Field>
            <BrassButton
              disabled={busy || threshold === '' || Number(threshold) === p.low_stock_threshold}
              className="min-h-12 self-end"
              onClick={() =>
                void run(async () => {
                  await setLowStockThreshold(p.id, Number(threshold))
                  return `${p.name}: low-stock alert set to ${threshold} ${p.unit}`
                })
              }
            >
              Save alert level
            </BrassButton>
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-3 rounded-[8px] bg-kumkum px-3 py-2 font-semibold text-parchment">{error}</p>}
    </div>
  )
}
