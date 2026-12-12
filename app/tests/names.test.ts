// Names in the chosen script: display, search, old text, Chotu context, Chotu Lite.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Customer } from '../src/db/types.ts'
import { chotuContext } from '../src/lib/chotu.ts'
import { parseCommand } from '../src/lib/chotuLite.ts'
import { allSpellings, displayName, localizeText } from '../src/lib/names.ts'
import { matchesCustomer } from '../src/lib/search.ts'

// MOCK customers (made up for these tests).
const c = (id: string, name: string, name_kn = '', name_hi = ''): Customer => ({
  id, name, name_kn, name_hi, phone: '9845012345', area: '', credit_limit: 0, created_at: '2026-12-01T10:00:00+05:30', version: 1, updated_at: '', updated_by: 'd1',
})
const ramesh = c('c1', 'Ramesh Naik', 'ರಮೇಶ್ ನಾಯಕ್', 'रमेश नायक')
const sunita = c('c2', 'Sunita Sharma') // spellings not made yet (e.g. saved offline)

test('displayName: the chosen script, else the original', () => {
  assert.equal(displayName(ramesh, 'kn'), 'ರಮೇಶ್ ನಾಯಕ್')
  assert.equal(displayName(ramesh, 'hi'), 'रमेश नायक')
  assert.equal(displayName(ramesh, 'en'), 'Ramesh Naik')
  assert.equal(displayName(sunita, 'kn'), 'Sunita Sharma') // empty spelling -> falls back
  assert.equal(displayName(sunita, 'hi'), 'Sunita Sharma')
  assert.equal(displayName({ name: 'Old', name_kn: undefined }, 'kn'), 'Old') // rows from before this feature
  assert.equal(displayName({ name: 'X', name_kn: '  ' }, 'kn'), 'X')
})

test('allSpellings: original + Kannada + Hindi, no empties or repeats', () => {
  assert.deepEqual(allSpellings(ramesh), ['Ramesh Naik', 'ರಮೇಶ್ ನಾಯಕ್', 'रमेश नायक'])
  assert.deepEqual(allSpellings(sunita), ['Sunita Sharma'])
  assert.deepEqual(allSpellings({ name: 'ರವಿ', name_kn: 'ರವಿ' }), ['ರವಿ'])
})

test('search finds a customer by any of the three spellings', () => {
  for (const q of ['ramesh', 'RAMESH nai', 'ರಮೇಶ್', 'ನಾಯಕ್', 'रमेश', 'नायक']) assert.equal(matchesCustomer(ramesh, q), true, q)
  assert.equal(matchesCustomer(ramesh, 'ರವಿ'), false)
  assert.equal(matchesCustomer(sunita, 'ಸುನೀತಾ'), false) // no Kannada spelling yet
  assert.equal(matchesCustomer(sunita, 'sunita'), true)
  assert.equal(matchesCustomer(ramesh, '98450'), true) // phone search still works
  assert.equal(matchesCustomer({ name: 'Old', phone: '' }, 'old'), true) // old rows without the new fields
})

test('stored history text shows the name in the chosen script (stored text is not changed)', () => {
  const text = 'Udhaar ₹200 to Ramesh Naik (v1 → v2); Sunita Sharma paid'
  const out = localizeText(text, [ramesh, sunita], 'kn')
  assert.equal(out, 'Udhaar ₹200 to ರಮೇಶ್ ನಾಯಕ್ (v1 → v2); Sunita Sharma paid')
  assert.equal(localizeText(text, [ramesh, sunita], 'hi'), 'Udhaar ₹200 to रमेश नायक (v1 → v2); Sunita Sharma paid')
  assert.equal(localizeText(text, [ramesh, sunita], 'en'), text)
  // the longer name goes first, so "Ramesh" alone does not cut "Ramesh Naik" in half
  const short = c('c3', 'Ramesh', 'ರಮೇಶ್')
  assert.equal(localizeText('Ramesh Naik owes', [short, ramesh], 'kn'), 'ರಮೇಶ್ ನಾಯಕ್ owes')
})

test('Chotu gets names in the chosen script; never phone numbers', () => {
  const ctx = chotuContext([ramesh, sunita], [], [], 'kn')
  assert.deepEqual(ctx.customers.map((x) => x.name), ['ರಮೇಶ್ ನಾಯಕ್', 'Sunita Sharma'])
  assert.equal(JSON.stringify(ctx).includes('9845'), false)
  assert.deepEqual(chotuContext([ramesh], [], []).customers.map((x) => x.name), ['Ramesh Naik']) // default English
})

test('Chotu Lite finds a customer by a spelling in any script, once', () => {
  const people = [ramesh, sunita].flatMap((x) => allSpellings(x).map((name) => ({ id: x.id, name })))
  for (const q of ['ramesh 200 udhaar', 'ರಮೇಶ್ 200 ಉದ್ರಿ', 'रमेश 200 उधार']) {
    const r = parseCommand(q, people)
    assert.equal(r.kind, 'ok', q)
    assert.deepEqual((r as { customerIds: string[] }).customerIds, ['c1'], q) // not listed twice
  }
})
