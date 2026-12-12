// Server database: one SQLite file (better-sqlite3). Created and seeded on first start.
import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const SAMPLE_DIR = join(here, '..', '..', 'docs', 'sample-data')

// Must match app/src/lib/seedData.ts so phone and server seed the SAME rows.
export const OPENING_STOCK_AT = '2026-11-01T08:00:00+05:30'
export const openingStockTxnId = (productId) => 'a' + productId.slice(1)

// name_kn / name_hi = the name written in Kannada / Hindi letters (transliteration). '' = not made yet.
export const CUSTOMER_FIELDS = ['name', 'name_kn', 'name_hi', 'phone', 'area', 'credit_limit']
export const PRODUCT_FIELDS = ['name', 'name_kn', 'category', 'unit', 'price', 'low_stock_threshold']

const SCHEMA = `
-- One counter for the whole server. Every change (new entry, record edit) takes the
-- next number. Phones pull "everything after number N", so all phones see changes in
-- the same order -> every phone ends identical.
CREATE TABLE IF NOT EXISTS seq_counter (seq INTEGER PRIMARY KEY AUTOINCREMENT);

-- Append-only ledger. txn_id is UNIQUE, so the same entry sent twice is stored once.
-- (SQLite only auto-increments an INTEGER PRIMARY KEY, so server_seq is the primary
--  key and txn_id is a UNIQUE key; same guarantee as txn_id being the primary key.)
CREATE TABLE IF NOT EXISTS entries (
  server_seq   INTEGER PRIMARY KEY,
  txn_id       TEXT NOT NULL UNIQUE,
  type         TEXT NOT NULL,
  customer_id  TEXT,
  items        TEXT NOT NULL,           -- JSON array of {product_id, qty, unit_price}
  amount       INTEGER NOT NULL,
  payment_mode TEXT,
  device_id    TEXT NOT NULL,
  created_at   TEXT NOT NULL,           -- phone time
  note         TEXT,
  received_at  TEXT NOT NULL            -- server time
);

-- Editable records. field_meta remembers, per field, which version/time/device last
-- changed it. That is what lets us merge field by field on a conflict.
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_kn TEXT NOT NULL DEFAULT '', name_hi TEXT NOT NULL DEFAULT '',
  phone TEXT, area TEXT, credit_limit INTEGER NOT NULL,
  created_at TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
  field_meta TEXT NOT NULL DEFAULT '{}', last_seq INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_kn TEXT, category TEXT, unit TEXT, price INTEGER NOT NULL,
  low_stock_threshold INTEGER NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL, field_meta TEXT NOT NULL DEFAULT '{}', last_seq INTEGER NOT NULL
);

-- Edits already applied, by mutation_id. A replayed edit is answered "duplicate".
CREATE TABLE IF NOT EXISTS applied_mutations (
  mutation_id TEXT PRIMARY KEY, kind TEXT NOT NULL, result TEXT NOT NULL, applied_at TEXT NOT NULL
);

-- SMS reminders sent through Twilio, one row per txn_id (so a retry never sends twice).
-- Only the last 4 digits of the phone are kept, never the message.
CREATE TABLE IF NOT EXISTS sms_log (
  txn_id TEXT PRIMARY KEY, customer_id TEXT, to_last4 TEXT, status TEXT NOT NULL, -- sending | sent | failed | retry
  twilio_sid TEXT, error TEXT, detail TEXT, device_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, device_id TEXT, action TEXT NOT NULL, ref_id TEXT,
  summary TEXT NOT NULL, before TEXT, after TEXT
);
`

export function nextSeq(db) {
  return Number(db.prepare('INSERT INTO seq_counter DEFAULT VALUES').run().lastInsertRowid)
}

export function openDb(file) {
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.exec(SCHEMA)
  // A database file made before name_kn / name_hi existed gets the two columns added (data is kept).
  const have = db.prepare("SELECT name FROM pragma_table_info('customers')").all().map((r) => r.name)
  // sms_log made before the 'detail' column (Twilio's own error text) existed: add it.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('sms_log') WHERE name = 'detail'").get()) db.exec('ALTER TABLE sms_log ADD COLUMN detail TEXT')
  for (const col of ['name_kn', 'name_hi']) if (!have.includes(col)) db.exec(`ALTER TABLE customers ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`)
  // The server starts EMPTY, like the app. Demo data arrives from a phone
  // (Settings > Testing > Load demo data). Tests call seedDemo() directly.
  return db
}

function readSample(name) {
  return JSON.parse(readFileSync(join(SAMPLE_DIR, name), 'utf8'))
}

// Same sample data the phones load (Load demo data). Used by the tests.
export function seedDemo(db) {
  const customers = readSample('customers.json')
  const products = readSample('products.json')
  const txns = readSample('transactions.json')
  const now = new Date().toISOString()

  const insC = db.prepare(`INSERT INTO customers (id,name,phone,area,credit_limit,created_at,version,updated_at,updated_by,last_seq)
    VALUES (@id,@name,@phone,@area,@credit_limit,@created_at,1,@created_at,'seed',@seq)`)
  const insP = db.prepare(`INSERT INTO products (id,name,name_kn,category,unit,price,low_stock_threshold,version,updated_at,updated_by,last_seq)
    VALUES (@id,@name,@name_kn,@category,@unit,@price,@low_stock_threshold,1,@updated_at,'seed',@seq)`)

  db.transaction(() => {
    for (const c of customers) insC.run({ ...c, seq: nextSeq(db) })
    for (const p of products) insP.run({ ...p, updated_at: OPENING_STOCK_AT, seq: nextSeq(db) })
    for (const p of products)
      insertEntry(db, {
        txn_id: openingStockTxnId(p.id), type: 'stock_in', customer_id: null,
        items: [{ product_id: p.id, qty: p.stock, unit_price: 0 }], amount: 0, payment_mode: null,
        device_id: 'seed', created_at: OPENING_STOCK_AT, note: 'Opening stock',
      }, now)
    for (const t of txns) insertEntry(db, t, now)
    db.prepare('INSERT INTO audit_log (at,device_id,action,ref_id,summary,before,after) VALUES (?,?,?,?,?,?,?)').run(
      now, 'server', 'seed', null,
      `Server seeded: ${customers.length} customers, ${products.length} products, ${products.length + txns.length} entries`,
      null, null,
    )
  })()
}

/** Insert an entry unless its txn_id exists. Returns the new server_seq, or null if duplicate. */
export function insertEntry(db, e, receivedAt) {
  if (db.prepare('SELECT 1 FROM entries WHERE txn_id = ?').get(e.txn_id)) return null
  const seq = nextSeq(db)
  db.prepare(`INSERT OR IGNORE INTO entries (server_seq,txn_id,type,customer_id,items,amount,payment_mode,device_id,created_at,note,received_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
    seq, e.txn_id, e.type, e.customer_id ?? null, JSON.stringify(e.items ?? []), e.amount,
    e.payment_mode ?? null, e.device_id, e.created_at, e.note ?? null, receivedAt,
  )
  return seq
}

/** Testing only: wipe all shop data. seq_counter is kept, so server_seq keeps growing. */
export function resetAll(db) {
  db.transaction(() => {
    for (const t of ['entries', 'customers', 'products', 'applied_mutations', 'audit_log', 'sms_log']) db.prepare(`DELETE FROM ${t}`).run()
    db.prepare('INSERT INTO audit_log (at,device_id,action,ref_id,summary,before,after) VALUES (?,?,?,?,?,?,?)').run(
      new Date().toISOString(), 'server', 'reset', null, 'All shop data wiped (testing)', null, null,
    )
  })()
}
