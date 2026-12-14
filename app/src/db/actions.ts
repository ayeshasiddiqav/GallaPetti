// Every change to the data goes through these functions.
// Each one runs in ONE Dexie transaction that writes, all-or-nothing:
//   1. the ledger entry (or record change)
//   2. a sync_queue row (sent to the server in step 5)
//   3. an audit_log row (what happened, before/after, time, device)
// If anything fails (e.g. not enough stock) nothing is saved.
import { getGstRates, setGstRate } from './gst'
import { gstTotals } from '../lib/gst'
import { checkStock, getAllStock, getBalance, getStock, sumItems } from '../lib/ledger'
import { nowIso } from '../lib/time'
import { newId } from '../lib/uuid'
import { db, getDeviceId } from './db'
import type { AuditRow, Customer, EditPayload, Entry, LineItem, Product, SyncQueueRow } from './types'

/**
 * A problem the shopkeeper should see (bad input, not enough stock...).
 * `message` is a translation key like "err.amount"; `params` fill in its {{placeholders}}.
 */
export class LedgerError extends Error {
  params: Record<string, unknown>
  constructor(key: string, params: Record<string, unknown> = {}) {
    super(key)
    this.params = params
  }
}

export const TABLES = () => [db.entries, db.customers, db.products, db.sync_queue, db.audit_log]

function isWholePositive(n: number) {
  return Number.isInteger(n) && n > 0
}

/**
 * Add a row to the sync queue. `order` is strictly increasing (bigger than every row
 * already queued), so the server receives changes in exactly the order they happened.
 * Always called inside the action's transaction.
 */
export async function enqueue(kind: SyncQueueRow['kind'], mutationId: string, refId: string, payload: unknown, deviceId: string, at: string) {
  const last = await db.sync_queue.orderBy('order').last()
  const order = Math.max(Date.now() * 1000, (last?.order ?? 0) + 1)
  const row: SyncQueueRow = { mutation_id: mutationId, kind, order, ref_id: refId, payload, device_id: deviceId, created_at: at, status: 'pending' }
  await db.sync_queue.add(row)
}

async function writeEntry(entry: Entry, audit: Omit<AuditRow, 'id' | 'at' | 'device_id' | 'action' | 'ref_id'>) {
  await db.entries.add(entry)
  await enqueue('entry', entry.txn_id, entry.txn_id, entry, entry.device_id, entry.created_at)
  await db.audit_log.add({
    at: entry.created_at,
    device_id: entry.device_id,
    action: entry.type,
    ref_id: entry.txn_id,
    ...audit,
  })
}

function baseEntry(type: Entry['type'], deviceId: string): Pick<Entry, 'txn_id' | 'type' | 'device_id' | 'created_at' | 'sync_status' | 'server_seq'> {
  return { txn_id: newId(), type, device_id: deviceId, created_at: nowIso(), sync_status: 'pending', server_seq: null }
}

// ---------------- Sales ----------------

export type SaleInput = {
  mode: 'credit' | 'cash'
  customerId: string | null // required for credit
  items: { productId: string; qty: number }[]
  note?: string
  withGst?: boolean // credit "with items": add CGST + SGST on top, entry amount = total
}

export type SaleResult = { entry: Entry; lowStock: { name: string; stock: number; unit: string }[] }

/** Save a bill. Credit adds to the customer's khata; both modes deduct stock. */
export async function saveSale(input: SaleInput): Promise<SaleResult> {
  const deviceId = await getDeviceId()
  const gstRates = input.withGst ? await getGstRates() : {}
  return db.transaction('rw', TABLES(), async () => {
    if (input.items.length === 0) throw new LedgerError('err.no_items')
    if (input.mode === 'credit' && !input.customerId) throw new LedgerError('err.not_found')

    const [entries, products] = await Promise.all([db.entries.toArray(), db.products.toArray()])
    const byId = new Map(products.map((p) => [p.id, p]))
    let customer: Customer | undefined
    if (input.customerId) {
      customer = await db.customers.get(input.customerId)
      if (!customer) throw new LedgerError('err.not_found')
    }

    // Price is taken from the product now and frozen into the entry.
    const items: LineItem[] = input.items.map((i) => {
      const p = byId.get(i.productId)
      if (!p) throw new LedgerError('err.not_found')
      if (!isWholePositive(i.qty)) throw new LedgerError('err.qty')
      return { product_id: p.id, qty: i.qty, unit_price: p.price }
    })

    // Checked INSIDE the transaction, so two quick taps can never oversell.
    const problems = checkStock(entries, products, items)
    if (problems.length > 0) {
      const p = byId.get(problems[0]!.productId)!
      throw new LedgerError('err.stock', { name: p.name, n: problems[0]!.available })
    }

    // GST (only when asked): amount saved = subtotal + CGST + SGST.
    const gst = input.withGst ? gstTotals(items.map((i) => ({ qty: i.qty, unit_price: i.unit_price, gst_rate: gstRates[i.product_id] ?? 0 }))) : null
    const entry: Entry = {
      ...baseEntry(input.mode === 'credit' ? 'credit_sale' : 'cash_sale', deviceId),
      customer_id: customer?.id ?? null,
      items,
      amount: gst ? gst.total : sumItems(items),
      payment_mode: input.mode === 'cash' ? 'cash' : null,
      note: input.note?.trim() || null,
    }

    const stockBefore = getAllStock(entries)
    const stockNames = (sign: number) =>
      Object.fromEntries(items.map((i) => [byId.get(i.product_id)!.name, (stockBefore.get(i.product_id) ?? 0) - (sign ? i.qty : 0)]))
    const balanceBefore = customer ? getBalance(entries, customer.id) : null
    const who = customer ? customer.name : 'walk-in customer'

    await writeEntry(entry, {
      summary: `${input.mode === 'credit' ? 'Credit sale' : 'Cash sale'} ₹${entry.amount} to ${who} (${items.length} item${items.length > 1 ? 's' : ''})${gst && gst.cgst > 0 ? ` incl. GST: CGST ₹${gst.cgst} + SGST ₹${gst.sgst}` : ''}`,
      before: { balance: input.mode === 'credit' ? balanceBefore : undefined, stock: stockNames(0) },
      after: { balance: input.mode === 'credit' ? (balanceBefore ?? 0) + entry.amount : undefined, stock: stockNames(1) },
    })

    // Which sold items are now at/below their alert level?
    const lowStock = items
      .map((i) => byId.get(i.product_id)!)
      .map((p) => ({ name: p.name, unit: p.unit, threshold: p.low_stock_threshold, stock: (stockBefore.get(p.id) ?? 0) - entry.items.filter((x) => x.product_id === p.id).reduce((s, x) => s + x.qty, 0) }))
      .filter((x) => x.stock <= x.threshold)
      .map(({ name, stock, unit }) => ({ name, stock, unit }))

    return { entry, lowStock }
  })
}

// ---------------- Payments ----------------

export async function savePayment(input: { customerId: string; amount: number; mode: 'cash' | 'upi'; note?: string }): Promise<Entry> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    if (!isWholePositive(input.amount)) throw new LedgerError('err.amount')
    const customer = await db.customers.get(input.customerId)
    if (!customer) throw new LedgerError('err.not_found')
    const entries = await db.entries.toArray()
    const before = getBalance(entries, customer.id)

    const entry: Entry = {
      ...baseEntry('payment', deviceId),
      customer_id: customer.id,
      items: [],
      amount: input.amount,
      payment_mode: input.mode,
      note: input.note?.trim() || null,
    }
    await writeEntry(entry, {
      summary: `Payment ₹${entry.amount} (${input.mode === 'upi' ? 'UPI' : 'cash'}) from ${customer.name}`,
      before: { balance: before },
      after: { balance: before - entry.amount },
    })
    return entry
  })
}

// ---------------- Stock ----------------

/** New stock arrived (purchase). unitCost is optional (0 = not recorded). */
export async function saveStockIn(input: { productId: string; qty: number; unitCost: number; note?: string }): Promise<Entry> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    const p = await db.products.get(input.productId)
    if (!p) throw new LedgerError('err.not_found')
    if (!isWholePositive(input.qty)) throw new LedgerError('err.qty')
    if (!Number.isInteger(input.unitCost) || input.unitCost < 0) throw new LedgerError('err.amount')
    const before = getStock(await db.entries.toArray(), p.id)

    const entry: Entry = {
      ...baseEntry('stock_in', deviceId),
      customer_id: null,
      items: [{ product_id: p.id, qty: input.qty, unit_price: input.unitCost }],
      amount: input.qty * input.unitCost,
      payment_mode: null,
      note: input.note?.trim() || 'Stock in',
    }
    await writeEntry(entry, {
      summary: `Stock in: ${input.qty} ${p.unit} ${p.name}`,
      before: { stock: { [p.name]: before } },
      after: { stock: { [p.name]: before + input.qty } },
    })
    return entry
  })
}

/** Correct stock (damage, loss, count mismatch). delta is + or −, reason required. */
export async function saveStockAdjust(input: { productId: string; delta: number; reason: string }): Promise<Entry> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    const p = await db.products.get(input.productId)
    if (!p) throw new LedgerError('err.not_found')
    if (!Number.isInteger(input.delta) || input.delta === 0) throw new LedgerError('Change must be a whole number, not 0')
    if (!input.reason.trim()) throw new LedgerError('Write a reason (e.g. damaged, expired, recount)')
    const before = getStock(await db.entries.toArray(), p.id)
    if (before + input.delta < 0) throw new LedgerError(`Stock can't go below 0 (only ${before} ${p.unit} in stock)`)

    const entry: Entry = {
      ...baseEntry('stock_adjust', deviceId),
      customer_id: null,
      items: [{ product_id: p.id, qty: input.delta, unit_price: 0 }],
      amount: 0,
      payment_mode: null,
      note: input.reason.trim(),
    }
    await writeEntry(entry, {
      summary: `Stock adjusted: ${input.delta > 0 ? '+' : ''}${input.delta} ${p.unit} ${p.name} (${entry.note})`,
      before: { stock: { [p.name]: before } },
      after: { stock: { [p.name]: before + input.delta } },
    })
    return entry
  })
}

// ---------------- Editable records ----------------

export type NewCustomerInput = { name: string; nameKn?: string; nameHi?: string; phone?: string; openingDue?: number; area?: string; creditLimit?: number }

/** Mobile number check: empty is allowed (phone is optional), else 10 digits starting 6-9. */
function cleanPhone(raw: string | undefined): string {
  const phone = (raw ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
  if (phone && !/^[6-9]\d{9}$/.test(phone)) throw new LedgerError('err.phone')
  return phone
}

/** A spelling of the name in another script: just tidy spaces ('' = none yet). */
function cleanSpelling(raw: string | undefined): string {
  return (raw ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 80)
}

async function assertPhoneFree(phone: string, exceptId?: string) {
  if (phone && (await db.customers.filter((c) => c.phone === phone && c.id !== exceptId).count()) > 0) throw new LedgerError('err.phone_taken')
}

/**
 * Add a customer. Optional old due (money they owed before this app) is saved as an
 * append-only `opening_balance` entry, so it counts in the balance and syncs like any entry.
 * Error messages are translation keys (err.*), shown with t() by the screen.
 */
export async function addCustomer(input: NewCustomerInput): Promise<Customer> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    const name = input.name.trim().replace(/\s+/g, ' ')
    if (name.length < 1) throw new LedgerError('err.name')
    const phone = cleanPhone(input.phone)
    const creditLimit = input.creditLimit ?? 0
    const openingDue = input.openingDue ?? 0
    if (!Number.isInteger(creditLimit) || creditLimit < 0) throw new LedgerError('err.amount')
    if (!Number.isInteger(openingDue) || openingDue < 0) throw new LedgerError('err.amount')
    await assertPhoneFree(phone)

    const at = nowIso()
    const customer: Customer = {
      id: newId(),
      name,
      name_kn: cleanSpelling(input.nameKn),
      name_hi: cleanSpelling(input.nameHi),
      phone,
      area: (input.area ?? '').trim(),
      credit_limit: creditLimit,
      created_at: at,
      version: 1,
      updated_at: at,
      updated_by: deviceId,
    }
    await db.customers.add(customer)
    await enqueue('customer_create', newId(), customer.id, customer, deviceId, at)
    await db.audit_log.add({ at, device_id: deviceId, action: 'customer_add', ref_id: customer.id, summary: `Added customer ${name}`, before: null, after: { name, name_kn: customer.name_kn, name_hi: customer.name_hi, phone } })

    if (openingDue > 0) {
      const entry: Entry = {
        ...baseEntry('opening_balance', deviceId),
        customer_id: customer.id,
        items: [],
        amount: openingDue,
        payment_mode: null,
        note: 'Old due',
      }
      await writeEntry(entry, { summary: `Old due ₹${openingDue} for ${name}`, before: { balance: 0 }, after: { balance: openingDue } })
    }
    return customer
  })
}

/** Udhaar without items: just an amount and an optional note. */
export async function saveCreditAmount(input: { customerId: string; amount: number; note?: string }): Promise<Entry> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    if (!isWholePositive(input.amount)) throw new LedgerError('err.amount')
    const customer = await db.customers.get(input.customerId)
    if (!customer) throw new LedgerError('err.not_found')
    const before = getBalance(await db.entries.toArray(), customer.id)
    const entry: Entry = {
      ...baseEntry('credit_sale', deviceId),
      customer_id: customer.id,
      items: [],
      amount: input.amount,
      payment_mode: null,
      note: input.note?.trim() || null,
    }
    await writeEntry(entry, {
      summary: `Udhaar ₹${entry.amount} to ${customer.name}${entry.note ? ` (${entry.note})` : ''}`,
      before: { balance: before },
      after: { balance: before + entry.amount },
    })
    return entry
  })
}

/** New item in the shop. Starting quantity is saved as a stock_in entry (stock is never stored). */
export async function addProduct(input: { name: string; price: number; qty: number; lowAlert: number; gstRate?: number }): Promise<Product> {
  const deviceId = await getDeviceId()
  const product = await addProductRow(input, deviceId)
  await setGstRate(product.id, input.gstRate ?? 0)
  return product
}

async function addProductRow(input: { name: string; price: number; qty: number; lowAlert: number }, deviceId: string): Promise<Product> {
  return db.transaction('rw', TABLES(), async () => {
    const name = input.name.trim().replace(/\s+/g, ' ')
    if (!name) throw new LedgerError('err.item_name')
    for (const n of [input.price, input.qty, input.lowAlert]) if (!Number.isInteger(n) || n < 0) throw new LedgerError('err.amount')
    if ((await db.products.filter((p) => p.name.toLowerCase() === name.toLowerCase()).count()) > 0) throw new LedgerError('err.item_exists')

    const at = nowIso()
    const product: Product = {
      id: newId(),
      name,
      name_kn: '',
      category: '',
      unit: '',
      price: input.price,
      low_stock_threshold: input.lowAlert,
      version: 1,
      updated_at: at,
      updated_by: deviceId,
    }
    await db.products.add(product)
    await enqueue('product_create', newId(), product.id, product, deviceId, at)
    await db.audit_log.add({ at, device_id: deviceId, action: 'product_add', ref_id: product.id, summary: `Added item ${name} (₹${input.price})`, before: null, after: { name, price: input.price, low_alert: input.lowAlert } })

    if (input.qty > 0) {
      const entry: Entry = {
        ...baseEntry('stock_in', deviceId),
        customer_id: null,
        items: [{ product_id: product.id, qty: input.qty, unit_price: 0 }],
        amount: 0,
        payment_mode: null,
        note: 'Opening stock',
      }
      await writeEntry(entry, { summary: `Stock in: ${input.qty} ${name}`, before: { stock: { [name]: 0 } }, after: { stock: { [name]: input.qty } } })
    }
    return product
  })
}

/** A reminder was sent (SMS / WhatsApp / copied). Not money, so audit log only. */
export async function logReminder(input: { customerId: string; channel: 'sms' | 'whatsapp' | 'copy'; due: number; message: string }) {
  const deviceId = await getDeviceId()
  const c = await db.customers.get(input.customerId)
  await db.audit_log.add({
    at: nowIso(),
    device_id: deviceId,
    action: 'reminder_sent',
    ref_id: input.customerId,
    summary: `Reminder (${input.channel}) to ${c?.name ?? 'customer'} for ₹${input.due}`,
    before: null,
    after: { channel: input.channel, due: input.due, message: input.message },
  })
}

/**
 * Send an SMS reminder FROM THE SERVER (Twilio). It is only queued here (sync_queue + audit_log),
 * so it also works offline: the sync engine sends it as soon as the server is reachable.
 * The txn_id makes it idempotent: however often it is retried, the server sends it once.
 * Returns the txn_id, so the screen can follow what happened to it.
 */
export async function queueSms(input: { customerId: string; message: string; due: number }): Promise<string> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    const c = await db.customers.get(input.customerId)
    if (!c) throw new LedgerError('err.not_found')
    if (!c.phone) throw new LedgerError('err.phone')
    const body = input.message.trim()
    if (!body || body.length > 1000) throw new LedgerError('sms.too_long')
    const txnId = newId()
    const at = nowIso()
    await enqueue('sms_send', txnId, txnId, { txn_id: txnId, customer_id: c.id, to: c.phone, body, due: input.due }, deviceId, at)
    await db.audit_log.add({ at, device_id: deviceId, action: 'reminder_queued', ref_id: txnId, summary: `SMS reminder to ${c.name} for ₹${input.due} queued (Twilio)`, before: null, after: { channel: 'twilio', due: input.due, message: body } })
    return txnId
  })
}

/** Change a product's low-stock alert level (an edit: version goes up by 1). */
export async function setLowStockThreshold(productId: string, threshold: number): Promise<Product> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    if (!Number.isInteger(threshold) || threshold < 0) throw new LedgerError('Alert level must be a whole number (or 0)')
    const p = await db.products.get(productId)
    if (!p) throw new LedgerError('err.not_found')
    if (p.low_stock_threshold === threshold) return p

    const at = nowIso()
    const updated: Product = { ...p, low_stock_threshold: threshold, version: p.version + 1, updated_at: at, updated_by: deviceId }
    await db.products.put(updated)
    const payload: EditPayload = {
      id: p.id,
      base_version: p.version,
      changes: { low_stock_threshold: { from: p.low_stock_threshold, to: threshold } },
      updated_at: at,
    }
    await enqueue('product_update', newId(), p.id, payload, deviceId, at)
    await db.audit_log.add({
      at,
      device_id: deviceId,
      action: 'product_update',
      ref_id: p.id,
      summary: `Low-stock alert for ${p.name}: ${p.low_stock_threshold} → ${threshold}`,
      before: { low_stock_threshold: p.low_stock_threshold, version: p.version },
      after: { low_stock_threshold: threshold, version: updated.version },
    })
    return updated
  })
}

export type CustomerEdit = Partial<Pick<Customer, 'name' | 'name_kn' | 'name_hi' | 'phone' | 'area' | 'credit_limit'>>

/**
 * Edit a customer's details. Only the fields that really changed are sent, each with
 * its old and new value, so the server can merge field by field if another phone
 * edited the same customer meanwhile.
 */
export async function updateCustomer(id: string, edit: CustomerEdit): Promise<{ customer: Customer; payload: EditPayload; mutationId: string } | null> {
  const deviceId = await getDeviceId()
  return db.transaction('rw', TABLES(), async () => {
    const c = await db.customers.get(id)
    if (!c) throw new LedgerError('err.not_found')
    if (edit.name !== undefined) {
      edit = { ...edit, name: edit.name.trim().replace(/\s+/g, ' ') }
      if (!edit.name) throw new LedgerError('err.name')
    }
    for (const k of ['name_kn', 'name_hi'] as const) if (edit[k] !== undefined) edit = { ...edit, [k]: cleanSpelling(edit[k]) }
    // The name changed but its Kannada/Hindi spelling was left as it was: that spelling is now out of date.
    // Clear it, so the old spelling is never shown for the new name; it is made again when online.
    if (edit.name !== undefined && edit.name !== c.name) {
      for (const k of ['name_kn', 'name_hi'] as const) if (edit[k] === undefined || edit[k] === c[k]) edit = { ...edit, [k]: '' }
    }
    if (edit.phone !== undefined) {
      edit = { ...edit, phone: cleanPhone(edit.phone) }
      await assertPhoneFree(edit.phone!, id)
    }
    if (edit.credit_limit !== undefined && (!Number.isInteger(edit.credit_limit) || edit.credit_limit < 0))
      throw new LedgerError('Credit limit must be a whole number (or 0)')

    const changes: EditPayload['changes'] = {}
    for (const [k, v] of Object.entries(edit) as [keyof CustomerEdit, unknown][]) {
      if (v !== undefined && c[k] !== v) changes[k] = { from: c[k], to: v }
    }
    if (Object.keys(changes).length === 0) return null

    const at = nowIso()
    const updated: Customer = { ...c, ...edit, version: c.version + 1, updated_at: at, updated_by: deviceId }
    const payload: EditPayload = { id, base_version: c.version, changes, updated_at: at }
    const mutationId = newId()
    await db.customers.put(updated)
    await enqueue('customer_update', mutationId, id, payload, deviceId, at)
    await db.audit_log.add({
      at,
      device_id: deviceId,
      action: 'customer_update',
      ref_id: id,
      summary: `Edited ${c.name}: ${Object.keys(changes).join(', ')} (v${c.version} → v${updated.version})`,
      before: Object.fromEntries(Object.entries(changes).map(([k, ch]) => [k, ch.from])),
      after: Object.fromEntries(Object.entries(changes).map(([k, ch]) => [k, ch.to])),
    })
    return { customer: updated, payload, mutationId }
  })
}
