// Invoice helpers. PURE and display-only: nothing here changes a saved amount.
import type { Entry } from '../db/types'

/** GP-0001 style number: position of this bill among all itemised credit bills, oldest first. */
export function invoiceNumber(entries: Entry[], txnId: string): string {
  const seen = new Set<string>()
  const bills = entries
    .filter((e) => e.type === 'credit_sale' && e.items.length > 0 && !seen.has(e.txn_id) && seen.add(e.txn_id))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.txn_id.localeCompare(b.txn_id))
  return 'GP-' + String(bills.findIndex((e) => e.txn_id === txnId) + 1).padStart(4, '0')
}

/** Subtotal from the items; tax = saved amount − subtotal, split in two equal halves. */
export function invoiceTotals(e: Entry) {
  const subtotal = e.items.reduce((s, i) => s + i.qty * i.unit_price, 0)
  const tax = Math.max(0, e.amount - subtotal)
  const cgst = tax / 2
  const pct = subtotal > 0 ? Math.round((cgst / subtotal) * 10000) / 100 : 0
  return { subtotal, cgst, sgst: cgst, pct, grand: e.amount }
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function below100(n: number): string {
  return n < 20 ? ONES[n]! : TENS[Math.floor(n / 10)]! + (n % 10 ? ' ' + ONES[n % 10] : '')
}
function below1000(n: number): string {
  const h = Math.floor(n / 100)
  return [h ? ONES[h] + ' Hundred' : '', n % 100 ? below100(n % 100) : ''].filter(Boolean).join(' ')
}

/** 118 -> "One Hundred Eighteen Rupees Only" (Indian crore / lakh / thousand). */
export function amountInWords(amount: number): string {
  let n = Math.round(amount)
  if (n === 0) return 'Zero Rupees Only'
  const parts: string[] = []
  for (const [size, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']] as const) {
    if (n >= size) {
      parts.push(below1000(Math.floor(n / size)) + ' ' + name)
      n %= size
    }
  }
  if (n) parts.push(below1000(n))
  return parts.join(' ') + ' Rupees Only'
}
