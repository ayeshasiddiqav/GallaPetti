import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { getGstRates } from './gst'

// Live view of the whole local database. Any write (from any screen) makes
// every screen using this re-render with fresh numbers. undefined = still loading.
export function useLedger() {
  return useLiveQuery(async () => {
    const [customers, products, entries, pendingCount, lastAudit, gstRates] = await Promise.all([
      db.customers.toArray(),
      db.products.toArray(),
      db.entries.toArray(),
      db.sync_queue.count(),
      db.audit_log.orderBy('id').last(),
      getGstRates(),
    ])
    return { customers, products, entries, pendingCount, lastAudit, gstRates }
  }, [])
}

export type LedgerData = NonNullable<ReturnType<typeof useLedger>>
