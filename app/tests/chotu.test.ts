// Tests for Chotu's confirm-card logic: numbers come from the phone's own ledger,
// never from the AI; stock rules match the normal Udhaar screen.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Customer, Entry, Product } from '../src/db/types.ts'
import { chotuContext, chotuErrorKey, describeAction } from '../src/lib/chotu.ts'

const cust = (id: string, name: string, phone = ''): Customer => ({
  id, name, phone, area: '', credit_limit: 0, created_at: '2026-12-01T10:00:00+05:30', version: 1, updated_at: '', updated_by: 'd1',
})
const prod = (id: string, name: string, price: number): Product => ({
  id, name, name_kn: '', category: '', unit: 'kg', price, low_stock_threshold: 2, version: 1, updated_at: '', updated_by: 'd1',
})
let n = 0
const entry = (e: Partial<Entry>): Entry => ({
  txn_id: `t${++n}`, type: 'credit_sale', customer_id: null, items: [], amount: 0, payment_mode: null,
  device_id: 'd1', created_at: '2026-12-01T10:00:00+05:30', note: null, sync_status: 'synced', server_seq: n, ...e,
})

const customers = [cust('c1', 'Ramesh Naik', '9845012345'), cust('c2', 'Sunita Sharma')]
const products = [prod('p1', 'Sugar', 48)]
const entries = [
  entry({ type: 'opening_balance', customer_id: 'c1', amount: 800 }),
  entry({ type: 'stock_in', items: [{ product_id: 'p1', qty: 3, unit_price: 40 }] }),
  entry({ type: 'payment', customer_id: 'c2', amount: 50, payment_mode: 'cash' }), // Sunita: 50 advance
]

test('context sends names, dues, stock and prices but never phone numbers', () => {
  const ctx = chotuContext(customers, products, entries)
  assert.deepEqual(ctx.customers, [
    { id: 'c1', name: 'Ramesh Naik', due: 800 },
    { id: 'c2', name: 'Sunita Sharma', due: -50 },
  ])
  assert.deepEqual(ctx.products, [{ id: 'p1', name: 'Sugar', stock: 3, price: 48 }])
  assert.ok(!JSON.stringify(ctx).includes('9845012345'))
})

test('balance card shows the live due from the ledger', () => {
  const card = describeAction({ type: 'get_balance', customer_id: 'c1' }, customers, products, entries)
  assert.equal(card.kind, 'balance')
  assert.equal(card.kind === 'balance' && card.due, 800)
})

test('payment more than due shows the advance part', () => {
  const card = describeAction({ type: 'add_payment', customer_id: 'c1', amount: 1000, mode: 'cash' }, customers, products, entries)
  assert.ok(card.kind === 'payment')
  assert.equal(card.advance, 200)
})

test('udhaar with items: total from local prices; too much stock is flagged', () => {
  const ok = describeAction({ type: 'add_udhaar', customer_id: 'c1', items: [{ product_id: 'p1', qty: 2 }] }, customers, products, entries)
  assert.ok(ok.kind === 'udhaar')
  assert.equal(ok.amount, 96)
  assert.deepEqual(ok.stockProblems, [])
  const tooMuch = describeAction({ type: 'add_udhaar', customer_id: 'c1', items: [{ product_id: 'p1', qty: 5 }] }, customers, products, entries)
  assert.ok(tooMuch.kind === 'udhaar')
  assert.deepEqual(tooMuch.stockProblems, ['Sugar: 3'])
})

test('unknown customer or product on this phone -> missing (nothing to confirm)', () => {
  assert.equal(describeAction({ type: 'get_balance', customer_id: 'zzz' }, customers, products, entries).kind, 'missing')
  assert.equal(describeAction({ type: 'add_udhaar', customer_id: 'c1', items: [{ product_id: 'pX', qty: 1 }] }, customers, products, entries).kind, 'missing')
  assert.equal(describeAction({ type: 'add_payment', customer_id: 'c1', amount: 0, mode: 'cash' }, customers, products, entries).kind, 'missing')
})

test('server error codes map to translation keys', () => {
  assert.equal(chotuErrorKey('chotu_quota'), 'chotu.err_quota')
  assert.equal(chotuErrorKey('chotu_offline'), 'chotu.offline')
  assert.equal(chotuErrorKey('something_else'), 'chotu.err_failed')
})
