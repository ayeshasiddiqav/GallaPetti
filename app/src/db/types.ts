// Shapes of everything stored on the phone (IndexedDB via Dexie).

// Ledger entries are APPEND-ONLY: never edited or deleted. Balances and stock
// are always computed from them (see lib/ledger.ts).
// opening_balance = old due the customer already owed before using this app (counts in balance).
export type EntryType = 'credit_sale' | 'cash_sale' | 'payment' | 'stock_in' | 'stock_adjust' | 'opening_balance'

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
  name: string // exactly as typed (original)
  name_kn: string // the same name in Kannada letters ('' = not made yet)
  name_hi: string // the same name in Hindi (Devanagari) letters ('' = not made yet)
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
  kind: 'entry' | 'customer_create' | 'customer_update' | 'product_create' | 'product_update' | 'sms_send' // sms_send: sent by /sms/send, not /sync/push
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
  | 'product_add'
  | 'product_update'
  | 'reminder_sent' // SMS / WhatsApp / copied reminder, or SMS sent by the server (Twilio)
  | 'reminder_queued' // SMS reminder waiting to be sent by the server (e.g. phone offline)
  | 'reminder_failed' // the server could not send it (e.g. unverified trial number)
  | 'seed' // demo data loaded (Settings > Testing)
  | 'reset' // all data wiped (Settings > Testing)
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
