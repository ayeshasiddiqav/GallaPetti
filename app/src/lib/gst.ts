// GST maths. PURE functions (no database), so tests can run them directly.
// Whole rupees only, like the rest of the ledger.

export const GST_RATES = [0, 5, 12, 18] as const

export type GstLine = { qty: number; unit_price: number; gst_rate: number }
export type GstTotals = { subtotal: number; cgst: number; sgst: number; total: number }

/** Any unknown/old value counts as 0% (old products have no rate). */
export function cleanGstRate(rate: unknown): number {
  return (GST_RATES as readonly number[]).includes(rate as number) ? (rate as number) : 0
}

/**
 * Subtotal + CGST + SGST = Total.
 * Tax is worked out for the whole bill, then split in two EQUAL halves
 * (rounded to a whole rupee), so CGST is always the same as SGST.
 */
export function gstTotals(lines: GstLine[]): GstTotals {
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unit_price, 0)
  const tax = lines.reduce((s, l) => s + (l.qty * l.unit_price * cleanGstRate(l.gst_rate)) / 100, 0)
  const half = Math.round(tax / 2)
  return { subtotal, cgst: half, sgst: half, total: subtotal + half * 2 }
}
