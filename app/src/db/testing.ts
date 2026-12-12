// Settings > Testing tools: load the sample shop, or wipe everything.
// Demo data goes through the normal path (entries + sync_queue + audit_log),
// so it syncs to the server like real work. Its ids are fixed, so loading it
// on two phones (or twice) is stored once on the server (idempotent).
import customersJson from '../../../docs/sample-data/customers.json'
import productsJson from '../../../docs/sample-data/products.json'
import transactionsJson from '../../../docs/sample-data/transactions.json'
import { buildSeed, type RawCustomer, type RawProduct, type RawTransaction } from '../lib/seedData'
import { nowIso } from '../lib/time'
import { newId } from '../lib/uuid'
import { resetServer } from '../sync/api'
import { withLock } from '../sync/syncEngine'
import { addLog } from '../sync/syncStore'
import { enqueue, TABLES } from './actions'
import { db, getDeviceId } from './db'

/** Adds the sample shop (15 customers, 30 items, 60 past entries). Returns how many entries were added. */
export async function loadDemoData(): Promise<number> {
  const deviceId = await getDeviceId()
  const seed = buildSeed({
    customers: customersJson as RawCustomer[],
    products: productsJson as RawProduct[],
    transactions: transactionsJson as RawTransaction[],
  })
  return db.transaction('rw', TABLES(), async () => {
    let added = 0
    for (const c of seed.customers) {
      if (await db.customers.get(c.id)) continue
      await db.customers.add(c)
      await enqueue('customer_create', newId(), c.id, c, deviceId, c.created_at)
    }
    for (const p of seed.products) {
      if (await db.products.get(p.id)) continue
      await db.products.add(p)
      await enqueue('product_create', newId(), p.id, p, deviceId, p.updated_at)
    }
    for (const e of seed.entries) {
      if (await db.entries.get(e.txn_id)) continue
      const entry = { ...e, sync_status: 'pending' as const, server_seq: null }
      await db.entries.add(entry)
      await enqueue('entry', entry.txn_id, entry.txn_id, entry, entry.device_id, entry.created_at)
      added++
    }
    await db.audit_log.add({
      at: nowIso(),
      device_id: deviceId,
      action: 'seed',
      ref_id: null,
      summary: `Loaded demo data: ${seed.customers.length} customers, ${seed.products.length} items, ${added} entries`,
      before: null,
      after: { customers: seed.customers.length, products: seed.products.length, entries: added },
    })
    return added
  })
}

/**
 * Wipe all shop data on this phone, and on the server if it can be reached.
 * Keeps this phone's id, language and shop name. Runs under the sync lock so no
 * sync can push old data in the middle. Returns false if the server was not reset
 * (then the server's data will come back on the next sync).
 */
export async function resetAllData(): Promise<boolean> {
  return withLock(async () => {
    let serverReset = false
    try {
      await resetServer()
      serverReset = true
    } catch {
      serverReset = false
    }
    const deviceId = await getDeviceId()
    await db.transaction('rw', [...TABLES(), db.meta], async () => {
      await Promise.all([db.customers.clear(), db.products.clear(), db.entries.clear(), db.sync_queue.clear(), db.audit_log.clear()])
      await db.meta.bulkDelete(['last_pulled_seq', 'last_packet'])
      await db.audit_log.add({
        at: nowIso(),
        device_id: deviceId,
        action: 'reset',
        ref_id: null,
        summary: serverReset ? 'All data wiped on this phone and the server' : 'All data wiped on this phone (server not reachable)',
        before: null,
        after: { server_reset: serverReset },
      })
    })
    addLog('warn', serverReset ? 'Reset: phone and server wiped' : 'Reset: phone wiped, server not reachable')
    return serverReset
  })
}
