import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { ScreenShell } from '../components/ScreenShell'
import { Loading, Paper, Segmented } from '../components/ui'
import { db, getDeviceId } from '../db/db'
import type { AuditAction, AuditRow } from '../db/types'
import type { Nav } from '../lib/routes'
import { formatDateTime } from '../lib/time'

// Audit trail: every sale, payment, stock change, edit, sync event and conflict,
// newest first, with before -> after. Read from the phone's own DB, so it works offline.

type Filter = 'all' | 'sale' | 'payment' | 'stock' | 'edit' | 'sync' | 'conflict'

const GROUPS: Record<Exclude<Filter, 'all'>, AuditAction[]> = {
  sale: ['credit_sale', 'cash_sale'],
  payment: ['payment'],
  stock: ['stock_in', 'stock_adjust'],
  edit: ['customer_add', 'customer_update', 'product_update'],
  sync: ['sync', 'sync_error', 'duplicate', 'seed'],
  conflict: ['conflict', 'stock_conflict'],
}

const LABEL: Record<AuditAction, string> = {
  credit_sale: 'Credit sale',
  cash_sale: 'Cash sale',
  payment: 'Payment',
  stock_in: 'Stock in',
  stock_adjust: 'Stock adjust',
  customer_add: 'New customer',
  customer_update: 'Customer edit',
  product_update: 'Item edit',
  seed: 'Sample data',
  sync: 'Sync',
  sync_error: 'Sync error',
  duplicate: 'Duplicate',
  conflict: 'Conflict',
  stock_conflict: 'Stock conflict',
}

function tone(a: AuditAction) {
  if (a === 'conflict' || a === 'stock_conflict' || a === 'sync_error') return 'bg-kumkum text-parchment'
  if (a === 'payment' || a === 'sync') return 'bg-peacock text-parchment'
  if (a === 'duplicate') return 'bg-marigold text-ink'
  if (a === 'credit_sale' || a === 'cash_sale') return 'bg-rosewood-500 text-parchment'
  return 'bg-brass text-ink'
}

const PAGE = 150

export function HistoryScreen({ nav }: { nav: Nav }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [limit, setLimit] = useState(PAGE)
  const myDevice = useLiveQuery(() => getDeviceId(), [])
  const rows = useLiveQuery(async () => {
    const all = await db.audit_log.orderBy('id').reverse().toArray()
    return filter === 'all' ? all : all.filter((r) => GROUPS[filter].includes(r.action))
  }, [filter])

  return (
    <ScreenShell title="History" subtitle="Audit trail · saved on this phone, works offline" onBack={nav.back}>
      <div className="mb-4 overflow-x-auto">
        <div className="min-w-[560px]">
          <Segmented<Filter>
            label="Filter by type"
            value={filter}
            onChange={(f) => {
              setFilter(f)
              setLimit(PAGE)
            }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'sale', label: 'Sale' },
              { value: 'payment', label: 'Payment' },
              { value: 'stock', label: 'Stock' },
              { value: 'edit', label: 'Edit' },
              { value: 'sync', label: 'Sync' },
              { value: 'conflict', label: 'Conflict' },
            ]}
          />
        </div>
      </div>

      {!rows ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-parchment-dark/70">Nothing of this type yet.</p>
      ) : (
        <Paper className="ledger-paper divide-y divide-parchment-dark">
          {rows.slice(0, limit).map((r) => (
            <HistoryRow key={r.id} row={r} myDevice={myDevice} />
          ))}
        </Paper>
      )}
      {rows && rows.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mx-auto mt-4 block font-semibold text-brass-light underline">
          Show older ({rows.length - limit} more)
        </button>
      )}
    </ScreenShell>
  )
}

function deviceName(id: string, mine: string | undefined) {
  if (id === mine) return 'This phone'
  if (id.length > 12) return `Phone ${id.slice(0, 6)}`
  return id
}

function HistoryRow({ row, myDevice }: { row: AuditRow; myDevice: string | undefined }) {
  const changes = describeChange(row.before, row.after)
  return (
    <div className="px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-bold ${tone(row.action)}`}>{LABEL[row.action] ?? row.action}</span>
        <span className="tabular-nums text-ink/60">{formatDateTime(row.at)}</span>
        <span className="text-ink/60">· {deviceName(row.device_id, myDevice)}</span>
      </div>
      <p className="mt-1 font-semibold text-ink">{row.summary}</p>
      {changes.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-sm text-ink/75">
          {changes.map((c) => (
            <li key={c.key} className="tabular-nums">
              <span className="text-ink/55">{c.key}:</span> {c.before !== undefined && <span className="line-through decoration-kumkum/60">{c.before}</span>}
              {c.before !== undefined && c.after !== undefined && <span className="px-1 text-kumkum">→</span>}
              {c.after !== undefined && <span className="font-semibold">{c.after}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---- before/after as readable lines: "stock · Rice: 12 → 10" ----

function show(v: unknown): string {
  if (v === null) return '—'
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 80)
  return String(v)
}

function flat(o: unknown, prefix = ''): Record<string, unknown> {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {}
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined) continue
    const key = prefix ? `${prefix} · ${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v) && !prefix) Object.assign(out, flat(v, key))
    else out[key] = v
  }
  return out
}

function describeChange(before: unknown, after: unknown) {
  const b = flat(before)
  const a = flat(after)
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].slice(0, 8)
  return keys.map((key) => ({
    key,
    before: key in b ? show(b[key]) : undefined,
    after: key in a ? show(a[key]) : undefined,
  }))
}
