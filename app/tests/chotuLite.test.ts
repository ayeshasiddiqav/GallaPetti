// Tests for Chotu Lite: the offline, no-AI command parser (English, Hindi, Hinglish, Kannada).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { liteAction, matchCustomers, parseCommand, soundKey, toAsciiDigits } from '../src/lib/chotuLite.ts'
import { readFileSync } from 'node:fs'

const load = (l: string) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8'))
const [en, hi, kn] = ['en', 'hi', 'kn'].map(load)

// MOCK test customers (made up for these tests only).
const people = [
  { id: 'c1', name: 'Ramesh Naik' },
  { id: 'c2', name: 'Sunita Sharma' },
  { id: 'c3', name: 'ಬಸವರಾಜ್' }, // saved in Kannada
  { id: 'c4', name: 'प्रिया' }, // saved in Hindi
  { id: 'c5', name: 'Payal' },
]

const ok = (text: string, list = people) => {
  const r = parseCommand(text, list)
  assert.equal(r.kind, 'ok', `"${text}" should be understood`)
  return r as Extract<typeof r, { kind: 'ok' }>
}

test('English: balance, udhaar, payment', () => {
  assert.deepEqual(ok('Ramesh balance'), { kind: 'ok', intent: { type: 'balance' }, customerIds: ['c1'], name: 'Ramesh' })
  assert.deepEqual(ok('Ramesh 200 udhaar').intent, { type: 'udhaar', amount: 200 })
  assert.deepEqual(ok('Ramesh 200 credit').customerIds, ['c1'])
  assert.deepEqual(ok('Sunita 100 payment').intent, { type: 'payment', amount: 100, mode: 'cash' })
  assert.deepEqual(ok('Add payment ₹100 from Sunita').customerIds, ['c2'])
  assert.deepEqual(ok('Sunita 1,500 paid upi').intent, { type: 'payment', amount: 1500, mode: 'upi' })
})

test('Hinglish (Roman Hindi)', () => {
  assert.deepEqual(ok('Ramesh ka kitna baaki hai?').intent, { type: 'balance' })
  assert.deepEqual(ok('Ramesh ka kitna baaki hai?').customerIds, ['c1'])
  assert.deepEqual(ok('Ramesh ko 200 udhaar diya').intent, { type: 'udhaar', amount: 200 }) // "udhaar" wins over "diya"
  assert.deepEqual(ok('Sunita ne 300 diya').intent, { type: 'payment', amount: 300, mode: 'cash' })
  assert.deepEqual(ok('sunita 50 jama').customerIds, ['c2'])
})

test('Hindi (Devanagari), with Hindi digits', () => {
  assert.deepEqual(ok('रमेश का कितना बाकी है?').customerIds, ['c1']) // Hindi word finds an English-saved name
  assert.deepEqual(ok('रमेश को २०० रुपये उधार लिखो').intent, { type: 'udhaar', amount: 200 })
  assert.deepEqual(ok('सुनीता 100 जमा').intent, { type: 'payment', amount: 100, mode: 'cash' })
  assert.deepEqual(ok('प्रिया का बाकी').customerIds, ['c4'])
})

test('Kannada, with Kannada digits and word endings', () => {
  const r = ok('ರಮೇಶ್‌ಗೆ 200 ರೂಪಾಯಿ ಉದ್ರಿ ಬರೆ') // "ರಮೇಶ್" + "ಗೆ" ending
  assert.deepEqual(r.intent, { type: 'udhaar', amount: 200 })
  assert.deepEqual(r.customerIds, ['c1'])
  assert.deepEqual(ok('ಸುನೀತಾ ೧೦೦ ಜಮಾ').intent, { type: 'payment', amount: 100, mode: 'cash' })
  assert.deepEqual(ok('ಬಸವರಾಜ್ ಬಾಕಿ').customerIds, ['c3'])
  assert.deepEqual(ok('basavaraj baaki').customerIds, ['c3']) // English letters find a Kannada-saved name
})

test('partial and case-insensitive names', () => {
  assert.deepEqual(ok('RAMESH baaki').customerIds, ['c1'])
  assert.deepEqual(ok('ram baaki').customerIds, ['c1'])
  assert.deepEqual(ok('naik 20 udhaar').customerIds, ['c1'])
  assert.deepEqual(ok('Payal 20 udhaar').customerIds, ['c5']) // "Payal" is a name, not "pay"
})

test('several matches -> all returned (app shows buttons); full name picks one', () => {
  const two = [...people, { id: 'c9', name: 'Ramesh Kumar' }]
  assert.deepEqual(ok('Ramesh baaki', two).customerIds.sort(), ['c1', 'c9'])
  assert.deepEqual(ok('Ramesh Kumar baaki', two).customerIds, ['c9'])
})

test('no match -> empty list and the typed name (app offers "Add new customer")', () => {
  const r = ok('Mohan 300 udhaar')
  assert.deepEqual(r.customerIds, [])
  assert.equal(r.name, 'Mohan')
})

test('not understood -> unclear', () => {
  for (const s of ['hello', 'Ramesh', 'Ramesh udhaar', 'Ramesh 200', '200 udhaar', 'Ramesh 0 udhaar', 'Ramesh 10.5 udhaar', 'Ramesh 100 200 jama', '']) {
    assert.deepEqual(parseCommand(s, people), { kind: 'unclear' }, s)
  }
})

test('the example commands shown in each language are all understood', () => {
  for (const l of [en, hi, kn]) {
    for (const k of ['lite_ex1', 'lite_ex2', 'lite_ex3'] as const) {
      const r = parseCommand(l.chotu[k] as string, people)
      assert.equal(r.kind, 'ok', l.chotu[k])
      assert.equal((r as { customerIds: string[] }).customerIds.length, 1, l.chotu[k])
    }
  }
})

test('helpers: digits, sound keys, matching, action shape', () => {
  assert.equal(toAsciiDigits('१२३ ೪೫೬'), '123 456')
  assert.equal(soundKey('ramesh'), soundKey('रमेश'))
  assert.equal(soundKey('ರಮೇಶ್'), soundKey('रमेश'))
  assert.deepEqual(matchCustomers(people, []), [])
  assert.deepEqual(liteAction({ type: 'udhaar', amount: 5 }, 'c1'), { type: 'add_udhaar', customer_id: 'c1', amount: 5 })
  assert.deepEqual(liteAction({ type: 'payment', amount: 5, mode: 'upi' }, 'c1'), { type: 'add_payment', customer_id: 'c1', amount: 5, mode: 'upi' })
  assert.deepEqual(liteAction({ type: 'balance' }, 'c1'), { type: 'get_balance', customer_id: 'c1' })
})
