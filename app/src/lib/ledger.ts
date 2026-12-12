// Ledger maths. PURE functions: they only read the arrays they are given,
// never the database, so the same code runs in the app and in the tests.
// Rule: balances and stock are ALWAYS computed from entries, never stored.
//
// (Only `import type` here: types disappear at runtime, which lets Node run
//  this file directly in tests/ledger.test.ts.)
import type { Entry, LineItem, Product } from '../db/types'

/** Drop repeated txn_ids (keep the first). A replayed packet can never count twice. */
export function uniqueEntries(entries: Entry[]): Entry[] {
  const seen = new Set<string>()
  const out: Entry[] = []
  for (const e of entries) {
    if (seen.has(e.txn_id)) continue
    seen.add(e.txn_id)
    out.push(e)
  }
  return out
}

/** Oldest first. Times are compared as real instants (they may have different offsets). */
export function sortByTime(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
}

/** Sum of qty × unit_price, in rupees. */
export function sumItems(items: LineItem[]): number {
  return items.reduce((sum, i) => sum + i.qty * i.unit_price, 0)
}

/** How much one entry changes a customer's balance (+ owes more, − owes less). */
function balanceEffect(e: Entry): number {
  if (e.type === 'credit_sale' || e.type === 'opening_balance') return e.amount
  if (e.type === 'payment') return -e.amount
  return 0 // cash sales and stock changes do not touch the khata
}

/** Customer balance = old due + credit sales − payments. Positive = customer owes the shop. */
export function getBalance(entries: Entry[], customerId: string): number {
  let total = 0
  for (const e of uniqueEntries(entries)) {
    if (e.customer_id === customerId) total += balanceEffect(e)
  }
  return total
}

/** Balances for every customer in one pass. */
export function getAllBalances(entries: Entry[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const e of uniqueEntries(entries)) {
    if (!e.customer_id) continue
    map.set(e.customer_id, (map.get(e.customer_id) ?? 0) + balanceEffect(e))
  }
  return map
}

/** How one line of an entry changes stock. */
function stockEffect(type: Entry['type'], qty: number): number {
  if (type === 'stock_in' || type === 'stock_adjust') return qty // adjust qty is already signed
  if (type === 'credit_sale' || type === 'cash_sale') return -qty
  return 0
}

/** Stock = stock_in − sold ± adjustments (opening stock is a stock_in entry). */
export function getStock(entries: Entry[], productId: string): number {
  let total = 0
  for (const e of uniqueEntries(entries)) {
    for (const i of e.items) if (i.product_id === productId) total += stockEffect(e.type, i.qty)
  }
  return total
}

/** Stock for every product in one pass. */
export function getAllStock(entries: Entry[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const e of uniqueEntries(entries)) {
    for (const i of e.items) map.set(i.product_id, (map.get(i.product_id) ?? 0) + stockEffect(e.type, i.qty))
  }
  return map
}

export type LowStockItem = { product: Product; stock: number }

/** Products at or below their low-stock alert level, emptiest first. */
export function getLowStock(products: Product[], entries: Entry[]): LowStockItem[] {
  const stock = getAllStock(entries)
  return products
    .map((product) => ({ product, stock: stock.get(product.id) ?? 0 }))
    .filter((x) => x.stock <= x.product.low_stock_threshold)
    .sort((a, b) => a.stock / Math.max(1, a.product.low_stock_threshold) - b.stock / Math.max(1, b.product.low_stock_threshold))
}

export type StockProblem = { productId: string; available: number; message: string }

/**
 * Can these items be sold? Adds up repeated products in the cart first.
 * Returns one problem per product that would go below zero, e.g. "Only 1 kg in stock".
 */
export function checkStock(entries: Entry[], products: Product[], items: LineItem[]): StockProblem[] {
  const wanted = new Map<string, number>()
  for (const i of items) wanted.set(i.product_id, (wanted.get(i.product_id) ?? 0) + i.qty)
  const stock = getAllStock(entries)
  const problems: StockProblem[] = []
  for (const [productId, qty] of wanted) {
    const available = stock.get(productId) ?? 0
    if (qty > available) {
      const unit = products.find((p) => p.id === productId)?.unit ?? ''
      const message =
        available <= 0 ? 'Out of stock' : unit ? `Only ${available} ${unit} in stock` : `Only ${available} in stock`
      problems.push({ productId, available, message })
    }
  }
  return problems
}

// ---------- Summaries (by the phone's local calendar day) ----------

const pad = (n: number) => String(n).padStart(2, '0')

/** "2026-12-11" in local time. */
export function dayKey(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "2026-12" in local time. */
export function monthKey(iso: string | Date): string {
  return dayKey(iso).slice(0, 7)
}

export type Summary = {
  creditGiven: number // credit sales (udhaar given)
  collected: number // payments received against udhaar
  cashSales: number // sales paid immediately
  cashIn: number // money that came into the galla = collected + cashSales
  sales: number // all sales = creditGiven + cashSales
  count: number // number of entries counted
}

function summarize(entries: Entry[], keep: (e: Entry) => boolean): Summary {
  const s: Summary = { creditGiven: 0, collected: 0, cashSales: 0, cashIn: 0, sales: 0, count: 0 }
  for (const e of uniqueEntries(entries)) {
    if (!keep(e)) continue
    if (e.type === 'credit_sale') s.creditGiven += e.amount
    else if (e.type === 'payment') s.collected += e.amount
    else if (e.type === 'cash_sale') s.cashSales += e.amount
    else continue
    s.count++
  }
  s.cashIn = s.collected + s.cashSales
  s.sales = s.creditGiven + s.cashSales
  return s
}

/** Totals for one day, e.g. dailySummary(entries, "2026-12-11"). */
export function dailySummary(entries: Entry[], day: string): Summary {
  return summarize(entries, (e) => dayKey(e.created_at) === day)
}

/** Totals for one month, e.g. monthlySummary(entries, "2026-12"). */
export function monthlySummary(entries: Entry[], month: string): Summary {
  return summarize(entries, (e) => monthKey(e.created_at) === month)
}

export type HistoryRow = { entry: Entry; change: number; balanceAfter: number }

/** A customer's khata page: their entries oldest→newest with the running balance. */
export function customerHistory(entries: Entry[], customerId: string): HistoryRow[] {
  let running = 0
  const rows: HistoryRow[] = []
  for (const e of sortByTime(uniqueEntries(entries))) {
    if (e.customer_id !== customerId) continue
    const change = balanceEffect(e)
    running += change
    rows.push({ entry: e, change, balanceAfter: running })
  }
  return rows
}

export type PaymentCheck =
  | { ok: false; reason: 'not_positive' }
  | { ok: true; advance: number } // advance > 0: more than the due, must be confirmed

/**
 * Check a payment before saving. Amount must be a whole number above 0.
 * If it is more than the due, `advance` says how much extra would become an advance,
 * so the screen can ask "Save extra ₹X as advance?" first.
 * (Bug fix: a ₹6,000 payment typed instead of ₹600 on a ₹636 due was saved
 *  silently and showed a balance of −5,364.)
 */
export function checkPayment(due: number, amount: number): PaymentCheck {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, reason: 'not_positive' }
  return { ok: true, advance: Math.max(0, amount - Math.max(0, due)) }
}
