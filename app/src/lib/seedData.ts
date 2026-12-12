// Turns the sample JSON files (docs/sample-data) into our database rows.
// PURE (only `import type`), so the tests use exactly the same conversion as the app.
import type { Customer, Entry, Product } from '../db/types'

export type RawCustomer = { id: string; name: string; phone: string; area: string; credit_limit: number; created_at: string }
export type RawProduct = {
  id: string
  name: string
  name_kn: string
  category: string
  unit: string
  price: number
  stock: number // OPENING stock, before any transaction
  low_stock_threshold: number
}
export type RawTransaction = {
  txn_id: string
  type: string
  customer_id: string | null
  items: { product_id: string; qty: number; unit_price: number }[]
  amount: number
  payment_mode: string | null
  device_id: string
  created_at: string
  note: string | null
}

// Opening stock is recorded before the first sample transaction.
export const OPENING_STOCK_AT = '2026-11-01T08:00:00+05:30'

/**
 * Fixed txn_id for a product's opening-stock entry: same digits as the product id
 * with a leading "a". Every phone seeds the SAME id, so when phones sync later the
 * server sees one opening entry per product, not one per phone (no doubled stock).
 * Still a valid UUID v4 (version and variant digits are kept).
 */
export function openingStockTxnId(productId: string): string {
  return 'a' + productId.slice(1)
}

const ENTRY_TYPES = ['credit_sale', 'cash_sale', 'payment', 'stock_in', 'stock_adjust'] as const

export function buildSeed(raw: { customers: RawCustomer[]; products: RawProduct[]; transactions: RawTransaction[] }) {
  const customers: Customer[] = raw.customers.map((c) => ({
    ...c,
    name_kn: '', // filled by the app when online (transliteration)
    name_hi: '',
    version: 1,
    updated_at: c.created_at,
    updated_by: 'seed',
  }))

  // Drop the opening `stock` number from the product; it becomes an entry instead.
  const products: Product[] = raw.products.map(({ stock: _opening, ...p }) => ({
    ...p,
    version: 1,
    updated_at: OPENING_STOCK_AT,
    updated_by: 'seed',
  }))

  const opening: Entry[] = raw.products.map((p) => ({
    txn_id: openingStockTxnId(p.id),
    type: 'stock_in',
    customer_id: null,
    items: [{ product_id: p.id, qty: p.stock, unit_price: 0 }],
    amount: 0,
    payment_mode: null,
    device_id: 'seed',
    created_at: OPENING_STOCK_AT,
    note: 'Opening stock',
    // Sample data counts as already on the server (step 5 seeds the server from the same files).
    sync_status: 'synced',
    server_seq: null,
  }))

  const history: Entry[] = raw.transactions.map((t) => {
    if (!(ENTRY_TYPES as readonly string[]).includes(t.type)) throw new Error(`Unknown entry type: ${t.type}`)
    return {
      ...t,
      type: t.type as Entry['type'],
      payment_mode: t.payment_mode === 'cash' || t.payment_mode === 'upi' ? t.payment_mode : null,
      sync_status: 'synced',
      server_seq: null,
    }
  })

  return { customers, products, entries: [...opening, ...history] }
}
