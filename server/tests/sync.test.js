// Server sync tests: real HTTP on a random port, fresh temp SQLite file per test.
// Run: npm test (inside server/)
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createApp } from '../src/app.js'
import { openDb, seedDemo } from '../src/db.js'
import { balanceOf, stockOf } from '../src/sync.js'

const KEY = 'test-key'
const CUST = 'c0000000-0000-4000-8000-000000000001' // Basavaraj Patil
const CUST2 = 'c0000000-0000-4000-8000-000000000002'
const RICE = 'b0000000-0000-4000-8000-000000000001'

let dir, db, server, base

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'galla-test-'))
  db = openDb(join(dir, 't.db'))
  seedDemo(db) // the sample shop, same as a phone's "Load demo data"
  server = createApp({ db, apiKey: KEY }).listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}`
})
afterEach(async () => {
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

const api = async (path, body, key = KEY) => {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', 'x-api-key': key },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, body: await res.json() }
}
const pushAs = (device_id, mutations) => api('/sync/push', { device_id, mutations })

const entryMut = (device, e) => {
  const txn_id = e.txn_id ?? randomUUID()
  const payload = { txn_id, customer_id: null, items: [], payment_mode: null, note: null, device_id: device, created_at: new Date().toISOString(), ...e }
  return { mutation_id: txn_id, kind: 'entry', ref_id: txn_id, payload, device_id: device, created_at: payload.created_at }
}
const payment = (device, amount, customer = CUST) => entryMut(device, { type: 'payment', customer_id: customer, amount, payment_mode: 'cash' })
const sale = (device, qty, unit_price = 58, customer = CUST) =>
  entryMut(device, { type: 'credit_sale', customer_id: customer, items: [{ product_id: RICE, qty, unit_price }], amount: qty * unit_price })
const edit = (device, kind, id, base_version, changes, updated_at) => ({
  mutation_id: randomUUID(), kind, ref_id: id, device_id: device, created_at: updated_at,
  payload: { id, base_version, changes, updated_at },
})

test('seeded from sample data and /health needs no key, others do', async () => {
  assert.equal((await api('/health', undefined, 'wrong')).status, 200)
  assert.equal((await api('/stats', undefined, 'wrong')).status, 401)
  const s = (await api('/stats')).body
  assert.equal(s.customers, 15)
  assert.equal(s.products, 30)
  assert.equal(s.entries, 90) // 30 opening stock + 60 sample transactions
})

test('duplicate packet: same txn_id twice is stored once and reported "duplicate"', async () => {
  const m = payment('phone-A', 100)
  const before = balanceOf(db, CUST)
  const first = await pushAs('phone-A', [m])
  assert.equal(first.body.results[0].status, 'accepted')
  const again = await pushAs('phone-A', [m])
  assert.equal(again.body.results[0].status, 'duplicate')
  assert.equal(again.body.results[0].server_seq, first.body.results[0].server_seq)
  assert.equal(balanceOf(db, CUST), before - 100) // counted ONCE
  assert.equal(db.prepare('SELECT COUNT(*) n FROM entries WHERE txn_id = ?').get(m.mutation_id).n, 1)
})

test('two phones pay the same customer offline: both payments kept, balance correct', async () => {
  const before = balanceOf(db, CUST)
  const a = await pushAs('phone-A', [payment('phone-A', 200)])
  const b = await pushAs('phone-B', [payment('phone-B', 300)])
  assert.equal(a.body.results[0].status, 'accepted')
  assert.equal(b.body.results[0].status, 'accepted')
  assert.equal(balanceOf(db, CUST), before - 500)
})

test('halfway failure then retry: no duplicates, totals correct', async () => {
  const batch = [payment('phone-A', 10), sale('phone-A', 2), payment('phone-A', 20), sale('phone-A', 1), payment('phone-A', 30)]
  const bal0 = balanceOf(db, CUST)
  const stock0 = stockOf(db, RICE)
  // Connection dropped after the first 2 reached the server:
  await pushAs('phone-A', batch.slice(0, 2))
  // Phone never got the answer, so it retries the WHOLE queue:
  const retry = await pushAs('phone-A', batch)
  assert.deepEqual(retry.body.results.map((r) => r.status), ['duplicate', 'duplicate', 'accepted', 'accepted', 'accepted'])
  assert.equal(balanceOf(db, CUST), bal0 - 10 + 116 - 20 + 58 - 30)
  assert.equal(stockOf(db, RICE), stock0 - 3)
  assert.equal((await api('/stats')).body.entries, 95)
})

test('conflict, different fields: both edits kept', async () => {
  const t = Date.now()
  await pushAs('phone-B', [edit('phone-B', 'customer_update', CUST, 1, { area: { from: 'Vidyanagar', to: 'Gokul Road' } }, new Date(t).toISOString())])
  const r = await pushAs('phone-A', [edit('phone-A', 'customer_update', CUST, 1, { credit_limit: { from: 8000, to: 9000 } }, new Date(t + 1000).toISOString())])
  const res = r.body.results[0]
  assert.equal(res.status, 'accepted') // no clash: different fields
  assert.equal(res.record.area, 'Gokul Road')
  assert.equal(res.record.credit_limit, 9000)
  assert.equal(res.record.version, 3)
})

test('conflict, same field: later updated_at wins, other fields still merge, conflict logged', async () => {
  const t = Date.now()
  const phoneA = edit('phone-A', 'customer_update', CUST, 1,
    { credit_limit: { from: 8000, to: 6000 }, phone: { from: '9000011001', to: '9888877777' } }, new Date(t).toISOString())
  const phoneB = edit('phone-B', 'customer_update', CUST, 1, { credit_limit: { from: 8000, to: 7000 } }, new Date(t + 5000).toISOString())
  await pushAs('phone-B', [phoneB]) // B arrives first, but A pushes later with an OLDER edit
  const r = (await pushAs('phone-A', [phoneA])).body.results[0]
  assert.equal(r.status, 'conflict_resolved')
  assert.equal(r.record.credit_limit, 7000) // B's edit was later -> wins
  assert.equal(r.record.phone, '9888877777') // A's other field is kept
  assert.equal(r.conflicts[0].winner, 'phone-B')
  const log = db.prepare("SELECT * FROM audit_log WHERE action = 'conflict'").all()
  assert.equal(log.length, 1)
  assert.deepEqual(JSON.parse(log[0].before).server.value, 7000)
  assert.deepEqual(JSON.parse(log[0].before).incoming.value, 6000)
  assert.equal(JSON.parse(log[0].after).winner, 'phone-B')
  // Replaying the same edit does nothing:
  assert.equal((await pushAs('phone-A', [phoneA])).body.results[0].status, 'duplicate')
})

test('conflict tie on time: bigger device_id wins (same answer every time)', async () => {
  const at = new Date().toISOString()
  await pushAs('phone-A', [edit('phone-A', 'product_update', RICE, 1, { price: { from: 58, to: 60 } }, at)])
  const r = (await pushAs('phone-B', [edit('phone-B', 'product_update', RICE, 1, { price: { from: 58, to: 62 } }, at)])).body.results[0]
  assert.equal(r.record.price, 62) // 'phone-B' > 'phone-A'
})

test('oversell across two offline phones is flagged and logged, not hidden', async () => {
  const stock = stockOf(db, RICE)
  await pushAs('phone-A', [sale('phone-A', stock - 1)])
  const r = (await pushAs('phone-B', [sale('phone-B', 2)])).body.results[0]
  assert.equal(r.status, 'accepted')
  assert.equal(r.stock_conflicts[0].stock, -1)
  assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'stock_conflict'").get().n, 1)
})

test('pull returns changes after "since", in server_seq order', async () => {
  const { latest_seq } = (await api('/sync/pull?since=0')).body
  await pushAs('phone-A', [payment('phone-A', 5), payment('phone-B', 6, CUST2)])
  const p = (await api(`/sync/pull?since=${latest_seq}`)).body
  assert.equal(p.entries.length, 2)
  assert.ok(p.entries[0].server_seq < p.entries[1].server_seq)
  assert.equal(p.latest_seq, p.entries[1].server_seq)
  const all = (await api('/sync/pull?since=0')).body.entries.map((e) => e.server_seq)
  assert.deepEqual(all, [...all].sort((a, b) => a - b))
})

test('server starts empty without demo data', () => {
  const d = openDb(join(dir, 'empty.db'))
  assert.equal(d.prepare('SELECT COUNT(*) n FROM entries').get().n, 0)
  assert.equal(d.prepare('SELECT COUNT(*) n FROM customers').get().n, 0)
  d.close()
})

test('old due (opening_balance) counts in the balance; replay is a duplicate', async () => {
  const before = balanceOf(db, CUST2)
  const m = entryMut('phone-A', { type: 'opening_balance', customer_id: CUST2, amount: 750, note: 'Old due' })
  assert.equal((await pushAs('phone-A', [m])).body.results[0].status, 'accepted')
  assert.equal((await pushAs('phone-A', [m])).body.results[0].status, 'duplicate')
  assert.equal(balanceOf(db, CUST2), before + 750)
})

test('new item (product_create) is stored once and pulled by other phones', async () => {
  const id = randomUUID()
  const m = { mutation_id: randomUUID(), kind: 'product_create', ref_id: id, device_id: 'phone-A', created_at: new Date().toISOString(),
    payload: { id, name: 'Jaggery', price: 60, low_stock_threshold: 3, updated_at: new Date().toISOString() } }
  assert.equal((await pushAs('phone-A', [m])).body.results[0].status, 'accepted')
  assert.equal((await pushAs('phone-A', [m])).body.results[0].status, 'duplicate')
  const p = (await api('/sync/pull?since=0')).body.products.find((x) => x.id === id)
  assert.equal(p.name, 'Jaggery')
})

test('reset (testing) wipes shop data but server_seq keeps growing', async () => {
  const seqBefore = (await api('/stats')).body.latest_seq
  assert.equal((await api('/admin/reset', {}, 'wrong')).status, 401)
  assert.equal((await api('/admin/reset', {})).status, 200)
  const s = (await api('/stats')).body
  assert.equal(s.entries, 0)
  assert.equal(s.customers, 0)
  await pushAs('phone-A', [payment('phone-A', 5)])
  const e = (await api('/sync/pull?since=0')).body.entries[0]
  assert.ok(e.server_seq > seqBefore)
})
