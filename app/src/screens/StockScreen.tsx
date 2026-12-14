import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card } from '../components/plain'
import { AddItemSheet, AddStockSheet, EditGstSheet } from '../components/StockSheets'
import type { Product } from '../db/types'
import { useLedger } from '../db/useLedger'
import { getAllStock } from '../lib/ledger'
import { normalize } from '../lib/search'

// Stock: item name, big "qty left", small Low badge. "+ Add item" and "+ Add stock".
// Quantities are always computed from entries (stock_in − sold ± adjustments).
export function StockScreen() {
  const { t } = useTranslation()
  const data = useLedger()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [restock, setRestock] = useState<Product | null>(null)
  const [gstEdit, setGstEdit] = useState<Product | null>(null)

  const view = useMemo(() => {
    if (!data) return null
    const stock = getAllStock(data.entries)
    const list = data.products
      .filter((p) => !q || normalize(p.name).includes(normalize(q)) || normalize(p.name_kn).includes(normalize(q)))
      .map((p) => ({ p, left: stock.get(p.id) ?? 0 }))
      .sort((a, b) => a.p.name.localeCompare(b.p.name))
    return { list, stock }
  }, [data, q])

  if (!data || !view) return null

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <h2 className="flex-1 font-poster text-[1.7rem]">{t('stock.title')}</h2>
        <Button onClick={() => setAdding(true)}>
          <Plus size={22} aria-hidden="true" /> {t('stock.add_item')}
        </Button>
      </div>

      {data.products.length > 0 && (
        <label className="relative mb-4 block">
          <span className="sr-only">{t('stock.search')}</span>
          <Search size={22} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink/45" aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('stock.search')} className="h-14 w-full rounded-xl border-2 border-parchment-dark bg-cream pr-4 pl-12 text-lg focus:border-brass focus:outline-none" />
        </label>
      )}

      {data.products.length === 0 ? (
        <Card className="p-6 text-center text-lg text-ink/70">{t('stock.empty')}</Card>
      ) : view.list.length === 0 ? (
        <Card className="p-6 text-center text-ink/70">{t('stock.no_results')}</Card>
      ) : (
        <ul className="grid gap-3">
          {view.list.map(({ p, left }) => {
            const low = left <= p.low_stock_threshold
            return (
              <li key={p.id}>
                <Card className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-semibold">{p.name}</div>
                    {low && <span className="mt-1 inline-block rounded-full bg-marigold px-2.5 py-0.5 text-sm font-bold text-ink">{t('stock.low')}</span>}
                    <button type="button" onClick={() => setGstEdit(p)} aria-label={t('item.gst_title', { name: p.name })} className="mt-1 ml-1 inline-block min-h-8 rounded-full border-2 border-parchment-dark px-2.5 text-sm font-semibold text-ink/70">
                      GST {data.gstRates[p.id] ?? 0}%
                    </button>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`money text-3xl leading-none font-bold ${left <= 0 ? 'text-kumkum' : 'text-ink'}`}>{left}</div>
                    <div className="text-sm text-ink/55">
                      {p.unit} {t('stock.left')}
                    </div>
                  </div>
                  <Button tone="outline" onClick={() => setRestock(p)} aria-label={`${t('stock.add_stock')}: ${p.name}`} className="min-w-12 shrink-0 px-3">
                    <Plus size={24} aria-hidden="true" />
                    <span className="hidden sm:inline">{t('stock.add_stock')}</span>
                  </Button>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <EditGstSheet product={gstEdit} current={gstEdit ? (data.gstRates[gstEdit.id] ?? 0) : 0} onClose={() => setGstEdit(null)} />
      <AddItemSheet open={adding} onClose={() => setAdding(false)} />
      <AddStockSheet product={restock} stock={restock ? (view.stock.get(restock.id) ?? 0) : 0} onClose={() => setRestock(null)} />
    </>
  )
}
