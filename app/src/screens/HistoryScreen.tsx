import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BackHeader } from '../components/AppShell'
import { Card } from '../components/plain'
import { db, getDeviceId } from '../db/db'
import type { AuditAction, AuditRow, Customer } from '../db/types'
import { localeOf } from '../i18n'
import { localizeText } from '../lib/names'
import type { Nav } from '../lib/routes'

// Audit trail: every sale, payment, stock change, edit, sync event and conflict,
// newest first, with before -> after. Read from the phone's own DB, so it works offline.
// (Each row's summary is the stored log text, kept exactly as it was written. Only when showing it,
// a customer's name in it is swapped for the name in the chosen script; the stored text never changes.)

type Filter = 'all' | 'sale' | 'payment' | 'stock' | 'edit' | 'sync' | 'conflict'

const GROUPS: Record<Exclude<Filter, 'all'>, AuditAction[]> = {
  sale: ['credit_sale', 'cash_sale', 'opening_balance'],
  payment: ['payment'],
  stock: ['stock_in', 'stock_adjust', 'product_add'],
  edit: ['customer_add', 'customer_update', 'product_update', 'reminder_sent', 'reminder_queued', 'reminder_failed'],
  sync: ['sync', 'sync_error', 'duplicate', 'seed', 'reset'],
  conflict: ['conflict', 'stock_conflict'],
}
const FILTERS: Filter[] = ['all', 'sale', 'payment', 'stock', 'edit', 'sync', 'conflict']

function tone(a: AuditAction) {
  if (a === 'conflict' || a === 'stock_conflict' || a === 'sync_error' || a === 'reset' || a === 'reminder_failed') return 'bg-kumkum text-parchment'
  if (a === 'payment' || a === 'sync') return 'bg-peacock text-parchment'
  if (a === 'duplicate') return 'bg-marigold text-ink'
  if (a === 'credit_sale' || a === 'cash_sale' || a === 'opening_balance') return 'bg-rosewood-500 text-parchment'
  return 'bg-brass text-ink'
}

const PAGE = 150

export function HistoryScreen({ nav }: { nav: Nav }) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<Filter>('all')
  const [limit, setLimit] = useState(PAGE)
  const myDevice = useLiveQuery(() => getDeviceId(), [])
  const customers = useLiveQuery(() => db.customers.toArray(), [])
  const rows = useLiveQuery(async () => {
    const all = await db.audit_log.orderBy('id').reverse().toArray()
    return filter === 'all' ? all : all.filter((r) => GROUPS[filter].includes(r.action))
  }, [filter])

  return (
    <>
      <BackHeader title={t('history.title')} subtitle={t('history.subtitle')} onBack={nav.back} />
      <div role="radiogroup" aria-label={t('history.filter')} className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={filter === f}
            onClick={() => {
              setFilter(f)
              setLimit(PAGE)
            }}
            className={`min-h-12 shrink-0 rounded-full border-2 px-4 font-semibold ${filter === f ? 'border-rosewood-700 bg-rosewood-700 text-parchment' : 'border-parchment-dark bg-cream text-ink/75'}`}
          >
            {t(`history.f_${f}`)}
          </button>
        ))}
      </div>

      {rows && rows.length === 0 && <Card className="p-6 text-center text-ink/60">{t('history.empty')}</Card>}
      {rows && rows.length > 0 && (
        <Card>
          <ul className="divide-y divide-parchment-dark">
            {rows.slice(0, limit).map((r) => (
              <HistoryRow key={r.id} row={r} myDevice={myDevice} customers={customers ?? []} />
            ))}
          </ul>
        </Card>
      )}
      {rows && rows.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mx-auto mt-4 block min-h-12 font-semibold text-rosewood-700 underline">
          {t('history.more', { n: rows.length - limit })}
        </button>
      )}
    </>
  )
}

function HistoryRow({ row, myDevice, customers }: { row: AuditRow; myDevice: string | undefined; customers: Customer[] }) {
  const { t, i18n } = useTranslation()
  const changes = describeChange(row.before, row.after)
  const device = row.device_id === myDevice ? t('history.this_phone') : row.device_id.length > 12 ? t('history.phone', { id: row.device_id.slice(0, 6) }) : row.device_id
  const when = new Intl.DateTimeFormat(localeOf(i18n.language), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(row.at))
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className={`rounded-full px-2.5 py-0.5 font-bold ${tone(row.action)}`}>{t(`action.${row.action}`)}</span>
        <span className="money text-ink/60">{when}</span>
        <span className="text-ink/60">· {device}</span>
      </div>
      <p className="mt-1 font-semibold">{localizeText(row.summary, customers, i18n.language)}</p>
      {changes.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-[15px] text-ink/75">
          {changes.map((c) => (
            <li key={c.key} className="money">
              <span className="text-ink/55">{c.key}:</span> {c.before !== undefined && <span className="line-through decoration-kumkum/60">{c.before}</span>}
              {c.before !== undefined && c.after !== undefined && <span className="px-1 text-kumkum"> → </span>}
              {c.after !== undefined && <span className="font-semibold">{c.after}</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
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
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => k !== 'message').slice(0, 8)
  return keys.map((key) => ({
    key,
    before: key in b ? show(b[key]) : undefined,
    after: key in a ? show(a[key]) : undefined,
  }))
}
