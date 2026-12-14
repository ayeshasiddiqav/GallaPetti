import { cleanGstRate } from '../lib/gst'
import { db } from './db'

// GST rate per product lives in the `meta` table (key "gst_rates": productId -> rate).
// Why not on the product record: sync replaces whole product records with the
// server copy, which has no gst_rate, so a field there would be wiped.

const KEY = 'gst_rates'

export async function getGstRates(): Promise<Record<string, number>> {
  const row = await db.meta.get(KEY)
  return (row?.value as Record<string, number> | undefined) ?? {}
}

export async function setGstRate(productId: string, rate: number): Promise<void> {
  const rates = await getGstRates()
  await db.meta.put({ key: KEY, value: { ...rates, [productId]: cleanGstRate(rate) } })
}
