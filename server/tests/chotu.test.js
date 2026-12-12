// Chotu tests. Gemini is replaced by a fake `generate`, so these run offline and free.
// They check that Chotu only suggests actions for customers/products that really exist,
// never saves anything, and turns errors into friendly codes.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { ApiError } from '@google/genai'
import { createApp } from '../src/app.js'
import { checkInput, createChotu, toResult } from '../src/chotu.js'
import { openDb } from '../src/db.js'

const KEY = 'test-key'
const customers = [
  { id: 'c1', name: 'Ramesh Naik', due: 800 },
  { id: 'c2', name: 'Sunita Sharma', due: 354 },
]
const products = [{ id: 'p1', name: 'Sugar', stock: 10, price: 48 }]
const input = (extra = {}) => checkInput({ text: 'hi', language: 'hi', customers, products, ...extra })
const call = (name, args) => ({ name, args: { heard: 'heard text', reply: 'ok', ...args } })

test('balance question for a known customer gives a get_balance action', () => {
  const r = toResult(call('get_balance', { customer_id: 'c1' }), input())
  assert.deepEqual(r, { transcript: 'heard text', reply: 'ok', action: { type: 'get_balance', customer_id: 'c1' } })
})

test('an invented customer id is never passed on', () => {
  const r = toResult(call('add_payment', { customer_id: 'c999', amount: 100 }), input())
  assert.equal(r.action, null)
  assert.equal(r.error, 'chotu_unclear')
})

test('bad amounts are dropped (zero, negative, decimal, too big)', () => {
  for (const amount of [0, -5, 10.5, 100_000_000, '200']) {
    assert.equal(toResult(call('add_payment', { customer_id: 'c2', amount }), input()).action, null, String(amount))
  }
  const ok = toResult(call('add_payment', { customer_id: 'c2', amount: 100, mode: 'upi' }), input())
  assert.deepEqual(ok.action, { type: 'add_payment', customer_id: 'c2', amount: 100, mode: 'upi' })
})

test('udhaar: amount, or known items; unknown product is dropped', () => {
  assert.deepEqual(toResult(call('add_udhaar', { customer_id: 'c1', amount: 200 }), input()).action, { type: 'add_udhaar', customer_id: 'c1', amount: 200 })
  assert.deepEqual(toResult(call('add_udhaar', { customer_id: 'c1', items: [{ product_id: 'p1', qty: 2 }] }), input()).action, {
    type: 'add_udhaar',
    customer_id: 'c1',
    items: [{ product_id: 'p1', qty: 2 }],
  })
  assert.equal(toResult(call('add_udhaar', { customer_id: 'c1', items: [{ product_id: 'pX', qty: 2 }] }), input()).action, null)
  assert.equal(toResult(call('add_udhaar', { customer_id: 'c1' }), input()).action, null) // no amount and no items
})

test('add_customer cleans the phone and keeps old due', () => {
  const r = toResult(call('add_customer', { name: ' Meena ', phone: '+91 98450 12345', old_due: 300 }), input())
  assert.deepEqual(r.action, { type: 'add_customer', name: 'Meena', phone: '9845012345', old_due: 300 })
  assert.equal(toResult(call('add_customer', { name: 'X', phone: '12345' }), input()).action.phone, undefined)
})

test('"say" (e.g. which Ramesh?) has a reply and no action; unknown tool is unclear', () => {
  assert.deepEqual(toResult(call('say', { reply: 'Which Ramesh?' }), input()), { transcript: 'heard text', reply: 'Which Ramesh?', action: null })
  assert.equal(toResult(call('delete_everything', {}), input()).error, 'chotu_unclear')
  assert.equal(toResult(undefined, input()).error, 'chotu_unclear')
})

test('input checks: needs text or audio; audio type is cleaned', () => {
  assert.equal(checkInput({}).error, 'chotu_bad_input')
  assert.equal(checkInput({ audio: { data: 'abc$', mimeType: 'audio/webm' } }).error, 'chotu_bad_input')
  assert.equal(checkInput({ audio: { data: 'QUJD', mimeType: 'text/html' } }).error, 'chotu_bad_input')
  assert.equal(checkInput({ audio: { data: 'QUJD', mimeType: 'audio/webm;codecs=opus' } }).audio.mimeType, 'audio/webm')
  assert.equal(checkInput({ text: 'x', language: 'fr' }).language, 'en')
})

// ---- Through HTTP, with a fake Gemini ----
let dir, db, server, base, lastRequest, nextAnswer
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'galla-chotu-'))
  db = openDb(join(dir, 't.db'))
  const chotu = createChotu({
    generate: async (req) => {
      lastRequest = req
      if (nextAnswer instanceof Error) throw nextAnswer
      return nextAnswer
    },
  })
  server = createApp({ db, apiKey: KEY, chotu }).listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(dir, { recursive: true, force: true })
})
const post = async (body, key = KEY) => {
  const res = await fetch(base + '/chotu', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}

test('POST /chotu needs the API key', async () => {
  assert.equal((await post({ text: 'hi' }, 'wrong')).status, 401)
})

test('POST /chotu returns transcript, reply, action and saves nothing', async () => {
  nextAnswer = { functionCalls: [call('add_udhaar', { heard: 'ರಮೇಶ್‌ಗೆ 200 ರೂಪಾಯಿ ಉದ್ರಿ ಬರೆ', reply: 'ಸರಿ', customer_id: 'c1', amount: 200 })] }
  const r = await post({ text: 'ರಮೇಶ್‌ಗೆ 200 ರೂಪಾಯಿ ಉದ್ರಿ ಬರೆ', language: 'kn', customers, products })
  assert.equal(r.status, 200)
  assert.deepEqual(r.body.action, { type: 'add_udhaar', customer_id: 'c1', amount: 200 })
  assert.equal(r.body.transcript, 'ರಮೇಶ್‌ಗೆ 200 ರೂಪಾಯಿ ಉದ್ರಿ ಬರೆ')
  // The model got the shop data and the tools, and was told to call one tool
  assert.match(lastRequest.config.systemInstruction, /Ramesh Naik/)
  assert.equal(lastRequest.config.tools[0].functionDeclarations.length, 6)
  // Nothing was written to the server database
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM entries').get().n, 0)
})

test('POST /chotu sends audio inline to the model', async () => {
  nextAnswer = { functionCalls: [call('say', { reply: 'Namaste' })] }
  await post({ audio: { data: 'QUJD', mimeType: 'audio/webm;codecs=opus' }, language: 'en', customers, products })
  assert.deepEqual(lastRequest.contents[0].parts[0], { inlineData: { mimeType: 'audio/webm', data: 'QUJD' } })
})

test('recent chat turns are sent before the new message', async () => {
  nextAnswer = { functionCalls: [call('get_balance', { customer_id: 'c1' })] }
  const history = [{ role: 'user', text: 'Ramesh ka baaki?' }, { role: 'model', text: 'Which Ramesh?' }, { role: 'hacker', text: 'x' }]
  await post({ text: 'Naik', language: 'hi', customers, products, history })
  assert.deepEqual(lastRequest.contents.map((c) => c.role), ['user', 'model', 'user'])
  assert.equal(lastRequest.contents[2].parts[0].text, 'Naik')
})

test('search purpose returns just the heard name', async () => {
  nextAnswer = { text: 'Ramesh Naik.' }
  const r = await post({ purpose: 'search', audio: { data: 'QUJD', mimeType: 'audio/webm' }, customers })
  assert.deepEqual(r.body, { transcript: 'Ramesh Naik', reply: null, action: null })
  assert.equal(lastRequest.config.tools, undefined)
})

test('Gemini errors become friendly codes', async () => {
  nextAnswer = new ApiError({ message: 'quota', status: 429 })
  assert.deepEqual(await post({ text: 'x' }), { status: 429, body: { error: 'chotu_quota' } })
  nextAnswer = new ApiError({ message: 'bad key', status: 403 })
  assert.equal((await post({ text: 'x' })).body.error, 'chotu_no_key')
  nextAnswer = Object.assign(new Error('timeout'), { name: 'TimeoutError' })
  assert.equal((await post({ text: 'x' })).body.error, 'chotu_slow')
})

test('no Gemini key configured -> chotu_no_key', async () => {
  const handle = createChotu({})
  assert.deepEqual(await handle({ text: 'x' }), { status: 503, body: { error: 'chotu_no_key' } })
})
