import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gstTotals } from '../src/lib/gst.ts'

test('₹100 at 18% = ₹118 (CGST 9 + SGST 9)', () => {
  assert.deepEqual(gstTotals([{ qty: 1, unit_price: 100, gst_rate: 18 }]), { subtotal: 100, cgst: 9, sgst: 9, total: 118 })
})
