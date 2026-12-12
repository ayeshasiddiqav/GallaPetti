// Tests for the ledger maths, using the real sample data in docs/sample-data.
// Run: npm test   (Node's built-in test runner; Node runs the .ts files directly)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Entry, LineItem } from '../src/db/types.ts'
import {
  checkPayment,
  checkStock,
  customerHistory,
  getAllBalances,
  getBalance,
  getLowStock,
  getStock,
  monthlySummary,
  sumItems,
  uniqueEntries,
} from '../src/lib/ledger.ts'
import { buildSeed, openingStockTxnId } from '../src/lib/seedData.ts'

const dir = new URL('../../docs/sample-data/', import.meta.url)
const readJson = (f: string) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))
const readme = readFileSync(new URL('README.md', dir), 'utf8')

const seed = buildSeed({
  customers: readJson('customers.json'),
  products: readJson('products.json'),
  transactions: readJson('transactions.json'),
})
const { customers, products, entries } = seed

const customerId = (name: string) => customers.find((c) => c.name === name)!.id
const productId = (name: string) => products.find((p) => p.name === name)!.id
const price = (name: string) => products.find((p) => p.name === name)!.price

// A new entry like the app makes (pending, from this phone).
let counter = 0
function newEntry(type: Entry['type'], customer: string | null, items: LineItem[], amount?: number): Entry {
  counter++
  return {
    txn_id: `test-${counter}`,
    type,
    customer_id: customer ? customerId(customer) : null,
    items,
    amount: amount ?? sumItems(items),
    payment_mode: type === 'payment' ? 'cash' : null,
    device_id: 'test-phone',
    created_at: '2026-12-12T10:00:00+05:30',
    note: null,
    sync_status: 'pending',
    server_seq: null,
  }
}
const line = (name: string, qty: number): LineItem => ({ product_id: productId(name), qty, unit_price: price(name) })

// Expected balances, read straight from the README table: "| Name | 817 |"
const expected = [...readme.matchAll(/^\| ([^|*]+?) \| (\d+) \|$/gm)]
  .filter((m) => m[1] !== 'Customer')
  .map((m) => ({ name: m[1]!, balance: Number(m[2]) }))
const expectedTotal = Number(/\*\*Total\*\* \| \*\*(\d+)\*\*/.exec(readme)![1])

test('README lists 15 customers and a total of ₹11,703', () => {
  assert.equal(expected.length, 15)
  assert.equal(expectedTotal, 11703)
})

test('every customer balance matches the README', () => {
  for (const row of expected) {
    assert.equal(getBalance(entries, customerId(row.name)), row.balance, row.name)
  }
})

test('total udhaar outstanding is ₹11,703', () => {
  const total = [...getAllBalances(entries).values()].reduce((a, b) => a + b, 0)
  assert.equal(total, 11703)
})

test('opening stock is stored as stock_in entries with fixed UUID v4 ids', () => {
  const opening = entries.filter((e) => e.note === 'Opening stock')
  assert.equal(opening.length, products.length)
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  for (const e of opening) {
    assert.equal(e.type, 'stock_in')
    assert.match(e.txn_id, uuidV4)
    assert.equal(e.txn_id, openingStockTxnId(e.items[0]!.product_id))
  }
})

test('stock is computed from entries (TC-06/TC-07 starting values)', () => {
  assert.equal(getStock(entries, productId('Moong Dal')), 22)
  assert.equal(getStock(entries, productId('Mustard Seeds')), 1)
})

test('TC-03: a duplicate txn_id is counted once', () => {
  const original = entries.find((e) => e.txn_id === 'd0000000-0000-4000-8000-000000000060')!
  const withReplay = [...entries, { ...original }]
  assert.equal(uniqueEntries(withReplay).length, entries.length)
  assert.equal(getBalance(withReplay, customerId('Parvati Hugar')), 508)
  assert.equal(entries.filter((e) => e.note !== 'Opening stock').length, 60)
})

test('TC-01: two offline credit sales for Sunita Sharma -> ₹540, stock reduced', () => {
  const before = { sugar: getStock(entries, productId('Sugar')), lux: getStock(entries, productId('Lux Soap')), parle: getStock(entries, productId('Parle-G Biscuit')) }
  const sale1 = newEntry('credit_sale', 'Sunita Sharma', [line('Sugar', 2), line('Lux Soap', 1)])
  const sale2 = newEntry('credit_sale', 'Sunita Sharma', [line('Parle-G Biscuit', 5)])
  assert.equal(sale1.amount, 136)
  assert.equal(sale2.amount, 50)
  const after = [...entries, sale1, sale2]
  assert.equal(getBalance(after, customerId('Sunita Sharma')), 540)
  assert.equal(getStock(after, productId('Sugar')), before.sugar - 2)
  assert.equal(getStock(after, productId('Lux Soap')), before.lux - 1)
  assert.equal(getStock(after, productId('Parle-G Biscuit')), before.parle - 5)
})

test('TC-05: two payments for Ramesh Naik are both kept -> ₹300', () => {
  const p1 = newEntry('payment', 'Ramesh Naik', [], 200)
  const p2 = newEntry('payment', 'Ramesh Naik', [], 300)
  assert.equal(getBalance([...entries, p1, p2], customerId('Ramesh Naik')), 300)
})

test('TC-06: selling 2 kg Mustard Seeds is blocked with "Only 1 kg in stock"', () => {
  const problems = checkStock(entries, products, [line('Mustard Seeds', 2)])
  assert.equal(problems.length, 1)
  assert.equal(problems[0]!.message, 'Only 1 kg in stock')
  // 1 kg is allowed and leaves 0
  assert.equal(checkStock(entries, products, [line('Mustard Seeds', 1)]).length, 0)
  const after = [...entries, newEntry('credit_sale', 'Anita Fernandes', [line('Mustard Seeds', 1)])]
  assert.equal(getStock(after, productId('Mustard Seeds')), 0)
})

test('checkStock adds up the same product listed twice in one bill', () => {
  const problems = checkStock(entries, products, [line('Mustard Seeds', 1), line('Mustard Seeds', 1)])
  assert.equal(problems.length, 1)
})

test('TC-07: 15 kg Moong Dal sale -> stock 7, low-stock alert, Basavaraj ₹2,617', () => {
  const sale = newEntry('credit_sale', 'Basavaraj Patil', [line('Moong Dal', 15)])
  assert.equal(sale.amount, 1800)
  const after = [...entries, sale]
  assert.equal(getStock(after, productId('Moong Dal')), 7)
  assert.equal(getBalance(after, customerId('Basavaraj Patil')), 2617)
  const low = new Map(getLowStock(products, after).map((x) => [x.product.name, x.stock]))
  assert.equal(low.get('Moong Dal'), 7)
  assert.equal(low.get('Nandini Ghee 500 ml'), 2)
  assert.equal(low.get('Bru Coffee 100 g'), 3)
  assert.equal(low.get('Mustard Seeds'), 1)
  assert.equal(low.get('Amul Butter 100 g'), 3)
  assert.equal(low.size, 5)
})

test('monthly summaries add up to the same total as the balances', () => {
  const nov = monthlySummary(entries, '2026-11')
  const dec = monthlySummary(entries, '2026-12')
  const credit = nov.creditGiven + dec.creditGiven
  const collected = nov.collected + dec.collected
  assert.equal(credit - collected, 11703)
  assert.equal(nov.count + dec.count, 55) // 41 credit sales + 14 payments
})

test('customer history running balance ends at the customer balance', () => {
  for (const c of customers) {
    const rows = customerHistory(entries, c.id)
    const last = rows.at(-1)?.balanceAfter ?? 0
    assert.equal(last, getBalance(entries, c.id), c.name)
  }
})

test('BUG −5,364: ₹6,000 paid on a ₹636 due must ask before saving ₹5,364 as advance', () => {
  const nasreen = customerId('Nasreen Banu Dharwadkar')
  const due = getBalance(entries, nasreen)
  assert.equal(due, 636)
  const check = checkPayment(due, 6000)
  assert.equal(check.ok, true)
  assert.equal(check.ok && check.advance, 5364) // screen asks "Save extra ₹5,364 as advance?"
  assert.deepEqual(checkPayment(due, 600), { ok: true, advance: 0 }) // normal payment: no question
  assert.deepEqual(checkPayment(due, 636), { ok: true, advance: 0 }) // exact due: no question
  assert.deepEqual(checkPayment(due, 0), { ok: false, reason: 'not_positive' })
  assert.deepEqual(checkPayment(due, -50), { ok: false, reason: 'not_positive' })
  assert.deepEqual(checkPayment(due, 12.5), { ok: false, reason: 'not_positive' })
  // Customer already has an advance (due < 0): the whole payment is extra.
  assert.deepEqual(checkPayment(-100, 50), { ok: true, advance: 50 })
})

test('old due (opening_balance) adds to the balance and shows in history', () => {
  const id = 'new-customer'
  const list = [newEntry('opening_balance', null, [], 750), newEntry('payment', null, [], 200)].map((e) => ({ ...e, customer_id: id }))
  assert.equal(getBalance(list, id), 550)
  assert.equal(getAllBalances(list).get(id), 550)
  const h = customerHistory(list, id)
  assert.deepEqual(h.map((r) => r.balanceAfter), [750, 550])
  // Old due is not "udhaar given today"
  assert.equal(monthlySummary(list, list[0]!.created_at.slice(0, 7)).creditGiven, 0)
})

test('udhaar without items (amount only) adds to balance and does not touch stock', () => {
  const e = { ...newEntry('credit_sale', null, [], 300), customer_id: 'x' }
  assert.equal(getBalance([e], 'x'), 300)
  assert.equal(getStock([...entries, e], productId('Moong Dal')), getStock(entries, productId('Moong Dal')))
})
