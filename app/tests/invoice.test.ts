import assert from 'node:assert/strict'
import { test } from 'node:test'
import { amountInWords } from '../src/lib/invoice.ts'

test('amount in words (Indian style)', () => {
  assert.equal(amountInWords(118), 'One Hundred Eighteen Rupees Only')
  assert.equal(amountInWords(125000), 'One Lakh Twenty Five Thousand Rupees Only')
})
