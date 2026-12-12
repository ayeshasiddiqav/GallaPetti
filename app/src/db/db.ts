import Dexie, { type EntityTable } from 'dexie'
import { newId } from '../lib/uuid'
import type { AuditRow, Customer, Entry, MetaRow, Product, SyncQueueRow } from './types'

// The local database (IndexedDB). It lives on the phone, needs no network
// and survives closing the browser.
class GallaDB extends Dexie {
  customers!: EntityTable<Customer, 'id'>
  products!: EntityTable<Product, 'id'>
  entries!: EntityTable<Entry, 'txn_id'>
  sync_queue!: EntityTable<SyncQueueRow, 'mutation_id'>
  audit_log!: EntityTable<AuditRow, 'id'>
  meta!: EntityTable<MetaRow, 'key'>

  constructor() {
    super('galla-petti')
    // First word = primary key. Others = indexes for fast lookups.
    this.version(1).stores({
      customers: 'id, name',
      products: 'id, name, category',
      entries: 'txn_id, type, customer_id, created_at, sync_status',
      sync_queue: 'mutation_id, created_at',
      audit_log: '++id, at, action, ref_id',
      meta: 'key',
    })
    // v2: queue rows get a strictly increasing `order`, so sync pushes them in the exact
    // order they happened (created_at has only 1-second precision).
    this.version(2)
      .stores({ sync_queue: 'mutation_id, order' })
      .upgrade(async (tx) => {
        const rows = await tx.table('sync_queue').toArray()
        rows.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
        let i = 0
        for (const r of rows) await tx.table('sync_queue').update(r.mutation_id, { order: Date.parse(r.created_at) * 1000 + i++ })
      })

    // v3: customers get name_kn / name_hi (the name in Kannada / Hindi letters). Old rows start empty,
    // and the app fills them in when online (sync/transliterate.ts).
    this.version(3)
      .stores({})
      .upgrade(async (tx) => {
        await tx.table('customers').toCollection().modify((c) => {
          c.name_kn ??= ''
          c.name_hi ??= ''
        })
      })

    // 'populate' runs ONCE, when the database is first created on this phone.
    // The app starts EMPTY: only this phone's id is created. Sample data is loaded
    // only on purpose, from Settings > Testing > Load demo data (db/testing.ts).
    this.on('populate', async (tx) => {
      await tx.table('meta').add({ key: 'device_id', value: newId() })
    })
  }
}

export const db = new GallaDB()

let cachedDeviceId: string | null = null

/** This phone's id, created once and kept in the meta table. */
export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId
  const row = await db.meta.get('device_id')
  if (row && typeof row.value === 'string') {
    cachedDeviceId = row.value
  } else {
    cachedDeviceId = newId()
    await db.meta.put({ key: 'device_id', value: cachedDeviceId })
  }
  return cachedDeviceId
}

/** Ask the browser not to clear our data when the phone is low on space. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    // not supported: IndexedDB still persists normally
  }
}
