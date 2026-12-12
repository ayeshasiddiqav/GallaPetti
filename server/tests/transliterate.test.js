// /transliterate tests. Gemini is replaced by a fake `generate` (no network, no cost).
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { ApiError } from '@google/genai'
import Database from 'better-sqlite3'
import { createApp } from '../src/app.js'
import { openDb } from '../src/db.js'
import { checkNames, cleanAnswer, createTransliterate } from '../src/transliterate.js'

const KEY = 'test-key'
const fake = (answer) => async (req) => ({ text: typeof answer === 'function' ? answer(req) : JSON.stringify(answer) })

test('checkNames: one name or a list, trimmed; bad input rejected', () => {
  assert.deepEqual(checkNames({ name: '  Ramesh   Naik ' }), { names: ['Ramesh Naik'] })
  assert.deepEqual(checkNames({ names: ['A', 'B'] }), { names: ['A', 'B'] })
  for (const bad of [{}, { name: '' }, { name: 5 }, { names: [] }, { names: ['x', 3] }, { names: Array(31).fill('a') }, { name: 'x'.repeat(81) }]) {
    assert.equal(checkNames(bad).error, 'bad_input', JSON.stringify(bad).slice(0, 40))
  }
})

test('cleanAnswer keeps only the right script; anything else becomes empty', () => {
  assert.deepEqual(cleanAnswer({ kn: 'ರಮೇಶ್', hi: 'रमेश' }), { kn: 'ರಮೇಶ್', hi: 'रमेश' })
  assert.deepEqual(cleanAnswer({ kn: 'Ramesh', hi: 'रमेश (Ramesh)' }), { kn: '', hi: '' }) // Latin letters = not a clean answer
  assert.deepEqual(cleanAnswer({ kn: 'रमेश', hi: 'ರಮೇಶ್' }), { kn: '', hi: '' }) // scripts swapped
  assert.deepEqual(cleanAnswer({ kn: 5 }), { kn: '', hi: '' })
  assert.deepEqual(cleanAnswer(undefined), { kn: '', hi: '' })
})

test('one name -> { kn, hi } only; the prompt carries only the name', async () => {
  let seen
  const h = createTransliterate({ generate: fake((req) => ((seen = req), JSON.stringify([{ name: 'Ramesh', kn: 'ರಮೇಶ್', hi: 'रमेश' }]))) })
  const r = await h({ name: 'Ramesh' })
  assert.equal(r.status, 200)
  assert.deepEqual(r.body, { kn: 'ರಮೇಶ್', hi: 'रमेश' })
  assert.equal(seen.contents[0].parts[0].text, '["Ramesh"]')
  assert.equal(seen.config.responseMimeType, 'application/json')
})

test('a list is matched by name even if Gemini shuffles it', async () => {
  const h = createTransliterate({
    generate: fake([
      { name: 'Sunita', kn: 'ಸುನೀತಾ', hi: 'सुनीता' },
      { name: 'Ramesh', kn: 'ರಮೇಶ್', hi: 'रमेश' },
    ]),
  })
  const r = await h({ names: ['Ramesh', 'Sunita'] })
  assert.deepEqual(r.body.results, [
    { name: 'Ramesh', kn: 'ರಮೇಶ್', hi: 'रमेश' },
    { name: 'Sunita', kn: 'ಸುನೀತಾ', hi: 'सुनीता' },
  ])
})

test('unusable answers: not JSON -> 502; missing/bad entries -> empty strings, not wrong names', async () => {
  assert.equal((await createTransliterate({ generate: fake(() => 'sorry!') })({ name: 'A' })).status, 502)
  assert.equal((await createTransliterate({ generate: fake({ not: 'a list' }) })({ name: 'A' })).status, 502)
  const r = await createTransliterate({ generate: fake([{ name: 'Other', kn: 'ಬೇರೆ', hi: 'और' }, { name: 'X', kn: 'a', hi: 'b' }]) })({ names: ['A', 'B', 'C'] })
  assert.deepEqual(r.body.results.map((x) => [x.kn, x.hi]), [['', ''], ['', ''], ['', '']])
})

test('a bad answer is asked again once, only for that name', async () => {
  const asked = []
  const h = createTransliterate({
    generate: async (req) => {
      const names = JSON.parse(req.contents[0].parts[0].text)
      asked.push(names)
      // first round: Sunita's Hindi comes with extra Latin text; second round: clean
      return { text: JSON.stringify(names.map((n) => (n === 'Sunita' && asked.length === 1 ? { name: n, kn: 'ಸುನೀತಾ', hi: 'सुनीता (Sunita)' } : { name: n, kn: n === 'Ramesh' ? 'ರಮೇಶ್' : 'ಸುನೀತಾ', hi: n === 'Ramesh' ? 'रमेश' : 'सुनीता' }))) }
    },
  })
  const r = await h({ names: ['Ramesh', 'Sunita'] })
  assert.deepEqual(asked, [['Ramesh', 'Sunita'], ['Sunita']])
  assert.deepEqual(r.body.results[1], { name: 'Sunita', kn: 'ಸುನೀತಾ', hi: 'सुनीता' })
})

test('Google errors become friendly codes; no key -> 503', async () => {
  const boom = (status) => createTransliterate({ generate: async () => { throw new ApiError({ message: 'x', status }) } })({ name: 'A' })
  assert.deepEqual((await boom(429)).body, { error: 'chotu_quota' })
  assert.deepEqual((await boom(503)).body, { error: 'chotu_busy' })
  assert.deepEqual(await createTransliterate({})({ name: 'A' }), { status: 503, body: { error: 'chotu_no_key' } })
  assert.equal((await createTransliterate({ generate: fake([]) })({})).status, 400)
})

// ---- over HTTP, plus the new customer fields in the database ----
let dir, db, server, base
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'galla-tr-'))
  db = openDb(join(dir, 't.db'))
  const transliterate = createTransliterate({ generate: fake([{ name: 'Ramesh', kn: 'ರಮೇಶ್', hi: 'रमेश' }]) })
  server = createApp({ db, apiKey: KEY, transliterate }).listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  await new Promise((r) => server.close(r))
  db.close()
  rmSync(dir, { recursive: true, force: true })
})
const post = async (path, body, key = KEY) => {
  const res = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}

test('POST /transliterate needs the x-api-key', async () => {
  assert.equal((await post('/transliterate', { name: 'Ramesh' }, 'wrong')).status, 401)
  const ok = await post('/transliterate', { name: 'Ramesh' })
  assert.equal(ok.status, 200)
  assert.deepEqual(ok.body, { kn: 'ರಮೇಶ್', hi: 'रमेश' })
})

test('name_kn / name_hi sync like any edit: stored on create, versioned on edit, merged on conflict', async () => {
  const id = randomUUID()
  const at = new Date().toISOString()
  const create = { mutation_id: randomUUID(), kind: 'customer_create', ref_id: id, device_id: 'A', created_at: at, payload: { id, name: 'Ramesh', name_kn: '', name_hi: '', phone: '', area: '', credit_limit: 0, created_at: at, updated_at: at } }
  const r1 = await post('/sync/push', { device_id: 'A', mutations: [create] })
  assert.equal(r1.body.results[0].record.name_kn, '')
  const edit = (device, changes, t) => ({ mutation_id: randomUUID(), kind: 'customer_update', ref_id: id, device_id: device, created_at: t, payload: { id, base_version: 1, changes, updated_at: t } })
  const t0 = Date.now()
  const a = await post('/sync/push', { device_id: 'A', mutations: [edit('A', { name_kn: { from: '', to: 'ರಮೇಶ್' }, name_hi: { from: '', to: 'रमेश' } }, new Date(t0).toISOString())] })
  assert.equal(a.body.results[0].record.name_kn, 'ರಮೇಶ್')
  assert.equal(a.body.results[0].record.version, 2)
  // Phone B also filled name_hi from the same old version, a little later: same field -> later one wins, logged.
  const b = await post('/sync/push', { device_id: 'B', mutations: [edit('B', { name_hi: { from: '', to: 'रमेष' } }, new Date(t0 + 3000).toISOString())] })
  assert.equal(b.body.results[0].status, 'conflict_resolved')
  assert.equal(b.body.results[0].record.name_hi, 'रमेष')
  assert.equal(b.body.results[0].record.name_kn, 'ರಮೇಶ್') // other field untouched
  // A non-text spelling is ignored, never written.
  const bad = await post('/sync/push', { device_id: 'A', mutations: [edit('A', { name_kn: { from: '', to: 42 } }, new Date(t0 + 9000).toISOString())] })
  assert.equal(bad.body.results[0].record.name_kn, 'ರಮೇಶ್')
  const pulled = await (await fetch(base + '/sync/pull?since=0', { headers: { 'x-api-key': KEY } })).json()
  assert.equal(pulled.customers.find((c) => c.id === id).name_hi, 'रमेष')
})

test('an old database file (no name_kn/name_hi columns) is upgraded and keeps its rows', () => {
  const file = join(dir, 'old.db')
  const old = new Database(file)
  old.exec(`CREATE TABLE customers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, area TEXT, credit_limit INTEGER NOT NULL,
    created_at TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL, field_meta TEXT NOT NULL DEFAULT '{}', last_seq INTEGER NOT NULL);
    INSERT INTO customers VALUES ('x','Old Customer','','',0,'t',1,'t','d','{}',1);`)
  old.close()
  const upgraded = openDb(file)
  assert.deepEqual(upgraded.prepare('SELECT name, name_kn, name_hi FROM customers').get(), { name: 'Old Customer', name_kn: '', name_hi: '' })
  upgraded.close()
})

test('server backfill: fills only empty spellings, as versioned + logged edits; a no-Gemini server does nothing', async () => {
  const { backfillSpellings } = await import('../src/transliterate.js')
  const file = join(dir, 'bf.db')
  const bdb = openDb(file)
  const ins = bdb.prepare(`INSERT INTO customers (id,name,name_kn,name_hi,phone,area,credit_limit,created_at,version,updated_at,updated_by,last_seq) VALUES (?,?,?,?,'','',0,'t',1,'t','d',1)`)
  ins.run('a', 'Ramesh', '', '')
  ins.run('b', 'Sunita', 'ಸುನೀತಾ (ತಿದ್ದಿದ್ದು)', '') // shopkeeper already typed a Kannada spelling: keep it
  ins.run('c', 'Done', 'ಡನ್', 'डन')
  assert.equal(await backfillSpellings(bdb, null), 0)
  const tr = createTransliterate({ generate: fake([{ name: 'Ramesh', kn: 'ರಮೇಶ್', hi: 'रमेश' }, { name: 'Sunita', kn: 'ಸುನೀತಾ', hi: 'सुनीता' }]) })
  assert.equal(await backfillSpellings(bdb, tr), 2)
  const rows = Object.fromEntries(bdb.prepare('SELECT id, name_kn, name_hi, version FROM customers').all().map((r) => [r.id, r]))
  assert.deepEqual(rows.a, { id: 'a', name_kn: 'ರಮೇಶ್', name_hi: 'रमेश', version: 2 })
  assert.deepEqual(rows.b, { id: 'b', name_kn: 'ಸುನೀತಾ (ತಿದ್ದಿದ್ದು)', name_hi: 'सुनीता', version: 2 })
  assert.equal(rows.c.version, 1) // nothing to do
  assert.equal(bdb.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='customer_update' AND device_id='server'").get().n, 2)
  assert.equal(await backfillSpellings(bdb, tr), 0) // run again: nothing left
  bdb.close()
})
