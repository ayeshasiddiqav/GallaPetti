// Shapes of everything stored on the phone (IndexedDB via Dexie).

// Ledger entries are APPEND-ONLY: never edited or deleted. Balances and stock
// are always computed from them (see lib/ledger.ts).
export type EntryType = 'credit_sale' | 'cash_sale' | 'payment' | 'stock_in' | 'stock_adjust'

export type LineItem = {
  product_id: string
  qty: number // stock_adjust: negative = loss/damage, positive = found/correction
  unit_price: number // sales: selling price; stock_in: purchase cost; adjust: 0
}

export type Entry = {
  txn_id: string // UUID v4, unique forever -> makes sync idempotent
  type: EntryType
  customer_id: string | null
  items: LineItem[]
  amount: number // whole rupees
  payment_mode: 'cash' | 'upi' | null
  device_id: string
  created_at: string // client time, ISO 8601 with offset
  note: string | null
  sync_status: 'pending' | 'synced'
  server_seq: number | null // set by the server after sync (step 5)
}

// Editable records carry version / updated_at / updated_by for conflict merging (step 6).
export type Customer = {
  id: string
  name: string
  phone: string
  area: string
  credit_limit: number
  created_at: string
  version: number
  updated_at: string
  updated_by: string
}

// No stock field on purpose: stock is computed from entries.
export type Product = {
  id: string
  name: string
  name_kn: string
  category: string
  unit: string
  price: number
  low_stock_threshold: number
  version: number
  updated_at: string
  updated_by: string
}

export type SyncQueueRow = {
  mutation_id: string // = txn_id for entries, so a retried push is a no-op on the server
  kind: 'entry' | 'customer_create' | 'customer_update' | 'product_update'
  order: number // strictly increasing: the queue is pushed in this order
  ref_id: string
  payload: unknown
  device_id: string
  created_at: string
  status: 'pending'
}

export type AuditAction =
  | EntryType
  | 'customer_add'
  | 'customer_update'
  | 'product_update'
  | 'seed'
  | 'sync' // a sync round finished
  | 'sync_error' // sync failed (will retry) or the server rejected an item
  | 'duplicate' // server said "already have this" (replay / retry)
  | 'conflict' // two phones edited the same field; winner chosen
  | 'stock_conflict' // two phones together sold more than the stock

/** An edit as sent to the server: only the changed fields, with old and new value. */
export type EditPayload = {
  id: string
  base_version: number // version this phone started from
  changes: Record<string, { from: unknown; to: unknown }>
  updated_at: string
}

export type AuditRow = {
  id?: number
  at: string
  device_id: string
  action: AuditAction
  ref_id: string | null
  summary: string
  before: unknown
  after: unknown
}

export type MetaRow = { key: string; value: unknown }
