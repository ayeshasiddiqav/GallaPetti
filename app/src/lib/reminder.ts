// Payment reminder helpers. PURE (tested in tests/reminder.test.ts).
// The message text itself is translated on the screen with t('sms.text').
import type { Entry, Product } from '../db/types'

// SIMULATED: a demo UPI id, not a real bank account. The UPI link in reminders is
// for the hackathon demo only, so judges can see how a real "pay now" link would work.
export const SIMULATED_UPI_ID = 'gallapetti.demo@upi'

/** SIMULATED UPI deep link: upi://pay?pa=...&pn=...&am=...&cu=INR */
export function upiLink(shopName: string, amount: number): string {
  const q = new URLSearchParams({ pa: SIMULATED_UPI_ID, pn: shopName, am: String(amount), cu: 'INR' })
  return `upi://pay?${q.toString().replace(/\+/g, '%20')}`
}

/** Last few things the customer took on udhaar, newest first, e.g. ["Rice ×2", "Oil ×1"]. */
export function lastItems(entries: Entry[], products: Product[], customerId: string, max = 4): string[] {
  const names = new Map(products.map((p) => [p.id, p.name]))
  const out: string[] = []
  const sales = entries
    .filter((e) => e.customer_id === customerId && e.type === 'credit_sale')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  for (const e of sales) {
    if (e.items.length) for (const i of e.items) out.push(`${names.get(i.product_id) ?? '?'} ×${i.qty}`)
    else if (e.note) out.push(e.note)
    if (out.length >= max) break
  }
  return out.slice(0, max)
}

/** Opens the phone's SMS app. Android uses "?body=", iPhone uses "&body=". */
export function smsLink(phone: string, body: string, ios: boolean): string {
  return `sms:+91${phone}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`
}

export function whatsappLink(phone: string, body: string): string {
  return `https://wa.me/91${phone}?text=${encodeURIComponent(body)}`
}

export function isIOS(userAgent: string): boolean {
  return /iPad|iPhone|iPod/.test(userAgent)
}

/** When the customer last took something on udhaar (newest credit sale), or null if never. */
export function lastPurchaseDate(entries: Entry[], customerId: string): Date | null {
  let best = -Infinity
  for (const e of entries) {
    if (e.customer_id !== customerId || e.type !== 'credit_sale') continue
    const ms = Date.parse(e.created_at)
    if (ms > best) best = ms
  }
  return best === -Infinity ? null : new Date(best)
}

/** A short date for the message in the shop's language, e.g. "12 Dec 2026". */
export function reminderDate(date: Date, lang: string): string {
  const locale = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}
