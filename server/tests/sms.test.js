// /sms/send tests. Twilio is replaced by a fake sender (no real SMS, no cost).
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createApp, originAllowed } from '../src/app.js'
import { openDb } from '../src/db.js'
import { createSms, createTwilioSender, toIndianE164, twilioError } from '../src/sms.js'

const KEY = 'test-key'
let dir, db
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'galla-sms-'))
  db = openDb(join(dir, 't.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})
const req = (extra = {}) => ({ txn_id: 'txn-0001-abcd', customer_id: 'c1', device_id: 'phone-A', to: '9845012345', body: 'Namaste, your due is ₹800', ...extra })
const audit = (action) => db.prepare('SELECT * FROM audit_log WHERE action = ?').all(action)

test('+91 formatting', () => {
  for (const ok of ['9845012345', '98450 12345', '+91 98450-12345', '919845012345', '09845012345']) assert.equal(toIndianE164(ok), '+919845012345', ok)
  for (const bad of ['12345', '5845012345', '+1 415 555 0100', '', null, 9845012345]) assert.equal(toIndianE164(bad), null, String(bad))
})

test('Twilio error codes -> friendly codes; only busy/network is retried', () => {
  assert.deepEqual(twilioError(400, 21608), { error: 'sms_unverified', retry: false })
  assert.deepEqual(twilioError(422, 572002), { error: 'sms_unverified', retry: false }) // what a trial account really answered
  assert.deepEqual(twilioError(400, 21211), { error: 'sms_bad_phone', retry: false })
  assert.deepEqual(twilioError(401, 20003), { error: 'sms_setup', retry: false })
  assert.deepEqual(twilioError(429, 20429), { error: 'sms_busy', retry: true })
  assert.deepEqual(twilioError(503, undefined), { error: 'sms_busy', retry: true })
  assert.deepEqual(twilioError(0, null), { error: 'sms_busy', retry: true })
  assert.deepEqual(twilioError(400, 99999), { error: 'sms_failed', retry: false })
})

test('the official twilio package is used: right To/From/Body; its errors become { ok: false, code, message }', async () => {
  let seen
  const client = { messages: { create: async (args) => ((seen = args), { sid: 'SM1' }) } }
  const send = createTwilioSender({ sid: 'ACtest', token: 'tok', from: '+15550001111', client })
  assert.deepEqual(await send('+919845012345', 'hi'), { ok: true, sid: 'SM1' })
  assert.deepEqual(seen, { to: '+919845012345', from: '+15550001111', body: 'hi' })
  // a RestException from the package: status, code, message, moreInfo
  const rest = Object.assign(new Error('The number is unverified'), { status: 400, code: 21608, moreInfo: 'https://www.twilio.com/docs/errors/21608' })
  const failing = createTwilioSender({ sid: 'ACtest', token: 'tok', from: '+1', client: { messages: { create: async () => { throw rest } } } })
  assert.deepEqual(await failing('+919845012345', 'hi'), { ok: false, httpStatus: 400, code: 21608, message: 'The number is unverified', moreInfo: 'https://www.twilio.com/docs/errors/21608' })
  // network trouble (no status) -> retryable
  const down = createTwilioSender({ sid: 'AC', token: 't', from: '+1', client: { messages: { create: async () => { throw new Error('ECONNRESET') } } } })
  const r = await down('+91', 'x')
  assert.equal(r.ok, false)
  assert.equal(r.httpStatus, 0)
  assert.equal(createTwilioSender({ sid: 'AC', token: '', from: '+1' }), null) // missing key -> off
})

test('sent once; the same txn_id again is "duplicate" and nothing is sent twice', async () => {
  const sent = []
  const h = createSms({ db, send: async (to, body) => (sent.push([to, body]), { ok: true, sid: 'SM123' }) })
  assert.deepEqual(await h(req()), { status: 200, body: { status: 'sent', sid: 'SM123' } })
  assert.deepEqual(await h(req()), { status: 200, body: { status: 'duplicate', sid: 'SM123' } })
  assert.deepEqual(sent, [['+919845012345', 'Namaste, your due is ₹800']])
  assert.equal(audit('reminder_sent').length, 1)
  const row = db.prepare('SELECT * FROM sms_log').get()
  assert.equal(row.to_last4, '2345') // privacy: no full number, no message text stored
  assert.equal(JSON.stringify(row).includes('Namaste'), false)
})

test('two requests at the same moment: only one reaches Twilio', async () => {
  let calls = 0
  let release
  const h = createSms({ db, send: () => (calls++, new Promise((r) => (release = () => r({ ok: true, sid: 'SM9' })))) })
  const first = h(req())
  const second = await h(req()) // while the first is still waiting for Twilio
  assert.deepEqual(second, { status: 409, body: { status: 'sending' } })
  release()
  assert.equal((await first).body.status, 'sent')
  assert.equal(calls, 1)
})

test('unverified trial number: friendly error, logged as reminder_failed, not retried', async () => {
  let calls = 0
  const h = createSms({ db, send: async () => (calls++, { ok: false, httpStatus: 400, code: 21608, message: 'Unverified number', moreInfo: 'https://www.twilio.com/docs/errors/21608' }) })
  const exact = { status: 200, body: { status: 'failed', error: 'sms_unverified', twilio: { code: 21608, message: 'Unverified number', more_info: 'https://www.twilio.com/docs/errors/21608' } } }
  assert.deepEqual(await h(req()), exact) // Twilio's exact error is passed on
  assert.deepEqual(await h(req()), exact) // same answer again (also the exact error), no new try
  assert.equal(calls, 1)
  assert.equal(audit('reminder_failed').length, 1)
})

test('Twilio busy / network down: 503 retry, and a later retry sends it', async () => {
  let n = 0
  const h = createSms({
    db,
    send: async () => {
      n++
      if (n === 1) throw new Error('ECONNRESET')
      if (n === 2) return { ok: false, httpStatus: 429, code: 20429 }
      return { ok: true, sid: 'SM7' }
    },
  })
  const retry = (code, m) => ({ status: 503, body: { status: 'retry', error: 'sms_busy', twilio: { code, message: m, more_info: null } } })
  assert.deepEqual(await h(req()), retry(null, 'ECONNRESET'))
  assert.deepEqual(await h(req()), retry(20429, ''))
  assert.deepEqual(await h(req()), { status: 200, body: { status: 'sent', sid: 'SM7' } })
  assert.equal(audit('reminder_failed').length, 0)
})

test('bad phone, missing keys, bad input', async () => {
  const h = createSms({ db, send: async () => ({ ok: true, sid: 'x' }) })
  assert.equal((await h(req({ txn_id: 'txn-bad-phone', to: '12345' }))).body.error, 'sms_bad_phone')
  assert.equal((await createSms({ db, send: null })(req({ txn_id: 'txn-no-keys' }))).body.error, 'sms_not_setup')
  assert.equal((await h({ txn_id: 'short', body: 'x' })).status, 400)
  assert.equal((await h(req({ txn_id: 'txn-empty-body', body: '  ' }))).status, 400)
  assert.equal((await h(req({ txn_id: 'txn-long-body', body: 'x'.repeat(1001) }))).status, 400)
})

test('a "sending" row left by a crash is never resent (we cannot know if Twilio sent it)', async () => {
  let calls = 0
  const h = createSms({ db, send: async () => (calls++, { ok: true, sid: 'x' }) })
  const old = new Date(Date.now() - 5 * 60_000).toISOString()
  db.prepare("INSERT INTO sms_log (txn_id,status,created_at,updated_at) VALUES ('txn-crashed-1','sending',?,?)").run(old, old)
  assert.deepEqual((await h(req({ txn_id: 'txn-crashed-1' }))).body, { status: 'failed', error: 'sms_unknown' })
  assert.equal(calls, 0)
})

test('POST /sms/send over HTTP needs the API key', async () => {
  const server = createApp({ db, apiKey: KEY, sms: createSms({ db, send: async () => ({ ok: true, sid: 'SMh' }) }) }).listen(0)
  await new Promise((r) => server.once('listening', r))
  const url = `http://127.0.0.1:${server.address().port}/sms/send`
  const post = (key) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(req()) })
  assert.equal((await post('wrong')).status, 401)
  assert.deepEqual(await (await post(KEY)).json(), { status: 'sent', sid: 'SMh' })
  await new Promise((r) => server.close(r))
})

test('trial template: the template name is sent instead of our text; the answer says template: true', async () => {
  const sent = []
  const sms = createSms({ db, send: async (to, body) => (sent.push({ to, body }), { ok: true, sid: 'SM9' }), template: ' sms_account_alerts ' })
  const r = await sms(req())
  assert.deepEqual(r, { status: 200, body: { status: 'sent', sid: 'SM9', template: true } })
  assert.deepEqual(sent, [{ to: '+919845012345', body: 'sms_account_alerts' }])
  assert.equal(audit('reminder_sent').length, 1)
  // no template set: our own text goes out, as before
  const plain = []
  const sms2 = createSms({ db, send: async (to, body) => (plain.push(body), { ok: true, sid: 'SM8' }), template: '  ' })
  assert.deepEqual((await sms2(req({ txn_id: 'txn-0002-abcd' }))).body, { status: 'sent', sid: 'SM8' })
  assert.deepEqual(plain, ['Namaste, your due is ₹800'])
})

test('CORS: the Vercel app and localhost are allowed, other websites are not', () => {
  assert.equal(originAllowed('https://galla-petti-pi.vercel.app', ''), true)
  assert.equal(originAllowed('http://localhost:5173', ''), true)
  assert.equal(originAllowed('http://127.0.0.1:4173', ''), true)
  assert.equal(originAllowed(undefined, ''), true)
  assert.equal(originAllowed('https://evil.example.com', ''), false)
  assert.equal(originAllowed('https://galla-petti-pi.vercel.app.evil.com', ''), false)
  assert.equal(originAllowed('https://other.example', 'https://other.example'), true)
})
