import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Entry, Product } from '../src/db/types.ts'
import { matchesCustomer } from '../src/lib/search.ts'
import { lastItems, lastPurchaseDate, reminderDate, smsLink, upiLink, whatsappLink } from '../src/lib/reminder.ts'

test('search works in English, Kannada and Hindi names and by phone digits', () => {
  assert.ok(matchesCustomer({ name: 'Ravi Kumar', phone: '9876543210' }, 'ravi'))
  assert.ok(matchesCustomer({ name: 'ರವಿ ಕುಮಾರ್', phone: '' }, 'ರವಿ'))
  assert.ok(matchesCustomer({ name: 'सुनीता शर्मा', phone: '' }, 'सुनीता'))
  assert.ok(matchesCustomer({ name: 'Ravi', phone: '9876543210' }, '3210'))
  assert.ok(!matchesCustomer({ name: 'Ravi', phone: '9876543210' }, 'Anita'))
  assert.ok(!matchesCustomer({ name: 'Ravi', phone: '' }, '12'))
})

test('reminder links: sms (Android ?body= / iPhone &body=), WhatsApp, SIMULATED UPI', () => {
  assert.equal(smsLink('9876543210', 'Hi ₹5', false), 'sms:+919876543210?body=Hi%20%E2%82%B95')
  assert.equal(smsLink('9876543210', 'Hi', true), 'sms:+919876543210&body=Hi')
  assert.equal(whatsappLink('9876543210', 'Hi there'), 'https://wa.me/919876543210?text=Hi%20there')
  const upi = upiLink('Sharma Store', 540)
  assert.ok(upi.startsWith('upi://pay?pa=gallapetti.demo%40upi&pn=Sharma%20Store&am=540&cu=INR'), upi)
})

test('last items: newest udhaar first, items or the note for amount-only udhaar', () => {
  const p: Product[] = [{ id: 'p1', name: 'Rice', name_kn: '', category: '', unit: 'kg', price: 50, low_stock_threshold: 1, version: 1, updated_at: '', updated_by: '' }]
  const base = { customer_id: 'c', amount: 0, payment_mode: null, device_id: 'd', sync_status: 'synced' as const, server_seq: 1 }
  const e: Entry[] = [
    { ...base, txn_id: '1', type: 'credit_sale', items: [{ product_id: 'p1', qty: 2, unit_price: 50 }], created_at: '2026-12-01T10:00:00+05:30', note: null },
    { ...base, txn_id: '2', type: 'credit_sale', items: [], created_at: '2026-12-05T10:00:00+05:30', note: 'Oil' },
    { ...base, txn_id: '3', type: 'payment', items: [], created_at: '2026-12-06T10:00:00+05:30', note: 'x' },
  ]
  assert.deepEqual(lastItems(e, p, 'c'), ['Oil', 'Rice ×2'])
})

test('last purchase date: newest udhaar only, null when none', () => {
  const base = { customer_id: 'c', amount: 0, payment_mode: null, items: [], note: null, device_id: 'd', sync_status: 'synced' as const, server_seq: 1 }
  const e: Entry[] = [
    { ...base, txn_id: '1', type: 'credit_sale', created_at: '2026-12-01T10:00:00+05:30' },
    { ...base, txn_id: '2', type: 'credit_sale', created_at: '2026-12-05T10:00:00+05:30' },
    { ...base, txn_id: '3', type: 'payment', created_at: '2026-12-09T10:00:00+05:30' },
  ]
  assert.equal(lastPurchaseDate(e, 'c')?.toISOString(), '2026-12-05T04:30:00.000Z')
  assert.equal(lastPurchaseDate(e, 'other'), null)
  assert.equal(reminderDate(new Date('2026-12-05T04:30:00Z'), 'en'), '5 Dec 2026')
})
