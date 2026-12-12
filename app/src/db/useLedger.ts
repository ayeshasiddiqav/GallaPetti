import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

// Live view of the whole local database. Any write (from any screen) makes
// every screen using this re-render with fresh numbers. undefined = still loading.
export function useLedger() {
  return useLiveQuery(async () => {
    const [customers, products, entries, pendingCount, lastAudit] = await Promise.all([
      db.customers.toArray(),
      db.products.toArray(),
      db.entries.toArray(),
      db.sync_queue.count(),
      db.audit_log.orderBy('id').last(),
    ])
    return { customers, products, entries, pendingCount, lastAudit }
  }, [])
}

export type LedgerData = NonNullable<ReturnType<typeof useLedger>>
