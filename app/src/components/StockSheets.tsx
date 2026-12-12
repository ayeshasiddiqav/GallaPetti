import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addProduct, saveStockIn } from '../db/actions'
import type { Product } from '../db/types'
import { errorText } from '../lib/errorText'
import { useToast } from '../lib/toastContext'
import { Button, ErrorLine, Field, Input, NumberInput } from './plain'
import { Sheet } from './Sheet'

/** "+ Add item": name, price, quantity now, low-stock alert level. */
export function AddItemSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} title={t('item.title')} onClose={onClose}>
      {open && <AddItemForm onDone={onClose} />}
    </Sheet>
  )
}

function AddItemForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [qty, setQty] = useState('')
  const [low, setLow] = useState('5')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const p = await addProduct({ name, price: Number(price || 0), qty: Number(qty || 0), lowAlert: Number(low || 0) })
      toast(t('item.added', { name: p.name }))
      onDone()
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field label={t('item.name')}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('item.name_ph')} autoFocus autoComplete="off" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('item.price')}>
          <NumberInput value={price} onChange={setPrice} placeholder="0" />
        </Field>
        <Field label={t('item.qty')}>
          <NumberInput value={qty} onChange={setQty} placeholder="0" />
        </Field>
      </div>
      <Field label={t('item.low')} hint={t('item.low_hint')}>
        <NumberInput value={low} onChange={setLow} />
      </Field>
      <ErrorLine text={error} />
      <Button type="submit" disabled={saving || !name.trim()}>
        {saving ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  )
}

/** "+ Add stock" for one item: quantity received (saved as a stock_in entry). */
export function AddStockSheet({ product, stock, onClose }: { product: Product | null; stock: number; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Sheet open={product !== null} title={product ? t('stock.add_stock_title', { name: product.name }) : ''} onClose={onClose}>
      {product && <AddStockForm product={product} stock={stock} onDone={onClose} />}
    </Sheet>
  )
}

function AddStockForm({ product, stock, onDone }: { product: Product; stock: number; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [qty, setQty] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const n = Number(qty || 0)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await saveStockIn({ productId: product.id, qty: n, unitCost: 0 })
      toast(t('stock.stock_added', { name: product.name, n, total: stock + n }))
      onDone()
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field label={t('stock.qty_received')} hint={t('stock.now', { n: stock })}>
        <NumberInput value={qty} onChange={setQty} placeholder="0" autoFocus className="h-16 text-3xl font-bold" />
      </Field>
      <ErrorLine text={error} />
      <Button type="submit" tone="peacock" disabled={saving || n <= 0}>
        {saving ? t('common.saving') : t('stock.add_stock')}
      </Button>
    </form>
  )
}
