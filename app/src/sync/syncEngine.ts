// The sync engine: sends this phone's queued changes, then fetches everyone else's.
//
//  1. PUSH  - send sync_queue rows in `order`, 50 at a time. For each answer from the
//             server ("accepted", "duplicate", "conflict_resolved") the row is removed
//             from the queue. If the network dies halfway, the rows not yet answered
//             stay queued and are simply sent again; the server answers "duplicate"
//             for any it already stored (txn_id / mutation_id are unique). So a retry
//             can never double-count.
//  2. PULL  - ask for everything after last_pulled_seq and apply it in server_seq order,
//             then save the new last_pulled_seq. Same order on every phone = same data.
//
// Only one sync runs at a time. It runs on start, when the phone comes back online,
// shortly after every new change, every 20 s, and when "Sync now" is tapped.
import { liveQuery } from 'dexie'
import { updateCustomer } from '../db/actions'
import { db, getDeviceId } from '../db/db'
import type { AuditRow, Customer, Entry, EditPayload, Product, SyncQueueRow } from '../db/types'
import { newId } from '../lib/uuid'
import { ApiError, getStats, hasApiKey, ping, pullSince, pushPacket, sendSms, type MutationOut, type Packet, type PushResult, type SmsPayload, type SmsResult } from './api'
import { addLog, getSyncState, setSyncState } from './syncStore'

const BATCH = 50
const nowIso = () => new Date().toISOString()

function toMutation(r: SyncQueueRow): MutationOut {
  return { mutation_id: r.mutation_id, kind: r.kind, ref_id: r.ref_id, payload: r.payload, device_id: r.device_id, created_at: r.created_at }
}

async function audit(row: Omit<AuditRow, 'id' | 'at' | 'device_id'> & { device_id?: string }) {
  await db.audit_log.add({ at: nowIso(), device_id: row.device_id ?? (await getDeviceId()), ...row })
}

// ---------------- push ----------------

type PushCounts = { accepted: number; duplicate: number; conflict: number; rejected: number }

/** Apply the server's answers to the local DB: one transaction per batch. */
async function applyPushResults(rows: SyncQueueRow[], results: PushResult[], counts: PushCounts) {
  const byId = new Map(results.map((r) => [r.mutation_id, r]))
  await db.transaction('rw', [db.sync_queue, db.entries, db.customers, db.products, db.audit_log], async () => {
    for (const row of rows) {
      const res = byId.get(row.mutation_id)
      if (!res) continue // no answer: stays queued, sent again next time
      await db.sync_queue.delete(row.mutation_id)

      if (res.status === 'rejected') {
        counts.rejected++
        await audit({ action: 'sync_error', ref_id: row.ref_id, summary: `Server rejected a ${row.kind}: ${res.error ?? 'unknown reason'}`, before: row.payload, after: null })
        continue
      }
      if (row.kind === 'entry') {
        await db.entries.update(row.ref_id, { sync_status: 'synced', server_seq: res.server_seq ?? null })
      }
      // Server's merged record is the truth (unless this phone has a newer edit still queued).
      const newerEdit = await db.sync_queue.filter((q) => q.ref_id === row.ref_id && q.mutation_id !== row.mutation_id).count()
      if (res.record && !newerEdit) {
        if (row.kind === 'product_update' || row.kind === 'product_create') await db.products.put(res.record as Product)
        else await db.customers.put(res.record as Customer)
      }

      if (res.status === 'accepted') counts.accepted++
      if (res.status === 'duplicate') {
        counts.duplicate++
        await audit({ action: 'duplicate', ref_id: row.ref_id, summary: `Server already had this ${row.kind} (resent after a retry) - ignored, not counted twice`, before: null, after: { status: 'duplicate', server_seq: res.server_seq ?? null } })
      }
      if (res.status === 'conflict_resolved') counts.conflict++
      for (const c of res.conflicts ?? []) {
        await audit({
          action: 'conflict',
          ref_id: row.ref_id,
          summary: `Conflict on ${c.field}: ${JSON.stringify(c.server.value)} (${c.server.device_id}) vs ${JSON.stringify(c.incoming.value)} (${c.incoming.device_id}) - ${c.winner} wins (later edit)`,
          before: { [c.server.device_id]: c.server.value, [c.incoming.device_id]: c.incoming.value },
          after: { winner: c.winner, [c.field]: c.result },
        })
      }
      for (const s of res.stock_conflicts ?? []) {
        await audit({
          action: 'stock_conflict',
          ref_id: row.ref_id,
          summary: `Stock conflict: ${s.name} oversold across phones, stock now ${s.stock}. Recount and adjust.`,
          before: null,
          after: { [s.name]: s.stock },
        })
      }
    }
  })
  return results
}

async function pushAll(): Promise<PushCounts & { results: PushResult[] }> {
  const deviceId = await getDeviceId()
  const counts: PushCounts = { accepted: 0, duplicate: 0, conflict: 0, rejected: 0 }
  const all: PushResult[] = []
  for (;;) {
    // SMS reminders are not data changes: they go to /sms/send (pushSms below), not /sync/push.
    const rows = (await db.sync_queue.orderBy('order').toArray()).filter((r) => r.kind !== 'sms_send').slice(0, BATCH)
    if (rows.length === 0) break
    const packet: Packet = { device_id: deviceId, mutations: rows.map(toMutation) }
    await db.meta.put({ key: 'last_packet', value: packet }) // for Judge Mode "Replay last packet"
    addLog('info', `Push: sending ${rows.length} change${rows.length > 1 ? 's' : ''}`)
    const { results } = await pushPacket(packet)
    await applyPushResults(rows, results, counts)
    all.push(...results)
    if (!results.length) break // server answered nothing: stop, retry later
  }
  return { ...counts, results: all }
}

// ---------------- SMS reminders (Twilio, sent by the server) ----------------

/**
 * Send every queued SMS reminder. Final answers (sent / already sent / failed) remove the row
 * and are written to the audit log once. "Try later" answers (offline, Twilio busy) keep it queued.
 */
async function pushSms(): Promise<{ sent: number; failed: number }> {
  const rows = (await db.sync_queue.orderBy('order').toArray()).filter((r) => r.kind === 'sms_send')
  let sent = 0
  let failed = 0
  for (const row of rows) {
    const p = row.payload as SmsPayload
    let res: SmsResult
    try {
      res = await sendSms({ ...p, device_id: row.device_id })
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) res = { status: 'failed', error: 'sms_bad_input' }
      else {
        addLog('warn', `SMS reminder not sent yet (${e instanceof ApiError ? e.message : String(e)}); will retry`)
        continue
      }
    }
    const name = (await db.customers.get(p.customer_id))?.name ?? 'customer'
    await db.transaction('rw', [db.sync_queue, db.audit_log], async () => {
      await db.sync_queue.delete(row.mutation_id)
      const already = await db.audit_log.where('ref_id').equals(p.txn_id).filter((a) => a.action === 'reminder_sent' || a.action === 'reminder_failed').count()
      if (already) return
      if (res.status === 'failed') {
        failed++
        await audit({ action: 'reminder_failed', ref_id: p.txn_id, summary: `SMS reminder to ${name} for ₹${p.due} failed (${res.error ?? 'unknown'})`, before: null, after: { channel: 'twilio', error: res.error ?? 'sms_failed', twilio: res.twilio ?? null } })
      } else {
        sent++
        await audit({ action: 'reminder_sent', ref_id: p.txn_id, summary: `SMS reminder sent to ${name} for ₹${p.due} (Twilio${res.status === 'duplicate' ? ', already sent before' : ''})`, before: null, after: { channel: 'twilio', due: p.due, sid: res.sid ?? null, message: p.body, ...(res.template ? { template: true } : {}) } })
      }
    })
  }
  if (sent || failed) addLog(failed ? 'warn' : 'ok', `SMS reminders: ${sent} sent, ${failed} failed`)
  return { sent, failed }
}

// ---------------- pull ----------------

async function pullAll(): Promise<{ newEntries: number; records: number }> {
  const since = Number((await db.meta.get('last_pulled_seq'))?.value ?? 0)
  const data = await pullSince(since)
  let newEntries = 0
  let records = 0
  await db.transaction('rw', [db.entries, db.customers, db.products, db.sync_queue, db.audit_log, db.meta], async () => {
    const pendingRefs = new Set((await db.sync_queue.toArray()).map((q) => q.ref_id))
    // Records: server copy wins, except ones this phone is still about to push.
    for (const c of data.customers) {
      if (pendingRefs.has(c.id as string)) continue
      await db.customers.put(c as Customer)
      records++
    }
    for (const p of data.products) {
      if (pendingRefs.has(p.id as string)) continue
      await db.products.put(p as Product)
      records++
    }
    // Entries in server_seq order, so every phone applies them in the same order.
    for (const e of [...data.entries].sort((a, b) => a.server_seq - b.server_seq)) {
      const local = await db.entries.get(e.txn_id)
      if (local) {
        if (local.server_seq !== e.server_seq || local.sync_status !== 'synced') await db.entries.update(e.txn_id, { server_seq: e.server_seq, sync_status: 'synced' })
        continue
      }
      const entry: Entry = {
        txn_id: e.txn_id,
        type: e.type as Entry['type'],
        customer_id: e.customer_id,
        items: e.items,
        amount: e.amount,
        payment_mode: e.payment_mode === 'cash' || e.payment_mode === 'upi' ? e.payment_mode : null,
        device_id: e.device_id,
        created_at: e.created_at,
        note: e.note,
        sync_status: 'synced',
        server_seq: e.server_seq,
      }
      await db.entries.add(entry)
      newEntries++
      const who = e.customer_id ? (await db.customers.get(e.customer_id))?.name : null
      const from = e.device_id.length > 12 ? `phone ${e.device_id.slice(0, 6)}` : e.device_id
      await db.audit_log.add({
        at: nowIso(),
        device_id: e.device_id,
        action: entry.type,
        ref_id: e.txn_id,
        summary: `From ${from}: ${entry.type.replace('_', ' ')}${entry.amount ? ` ₹${entry.amount}` : ''}${who ? ` · ${who}` : ''} (server #${e.server_seq})`,
        before: null,
        after: entry.items.length ? { amount: entry.amount, items: entry.items.length } : { amount: entry.amount },
      })
    }
    await db.meta.put({ key: 'last_pulled_seq', value: data.latest_seq })
  })
  return { newEntries, records }
}

// ---------------- one sync round ----------------

// A simple lock: jobs run one after another, never at the same time.
let lock: Promise<unknown> = Promise.resolve()
export function withLock<T>(job: () => Promise<T>): Promise<T> {
  const p = lock.then(job)
  lock = p.catch(() => undefined)
  return p
}

let waiting: Promise<void> | null = null

/** Run one sync (or join the one already waiting to start). Never throws. */
export function syncNow(reason = 'manual'): Promise<void> {
  if (waiting) return waiting
  waiting = withLock(async () => {
    waiting = null
    await runSync(reason)
  })
  return waiting
}

async function runSync(reason: string) {
  setSyncState({ browserOnline: navigator.onLine })
  if (getSyncState().forcedOffline || !navigator.onLine) return
  if (!hasApiKey()) {
    setSyncState({ lastError: 'VITE_API_KEY not set in app/.env.local', serverReachable: false })
    return
  }
  const reachable = await ping()
  const wasReachable = getSyncState().serverReachable
  setSyncState({ serverReachable: reachable })
  if (!reachable) {
    if (wasReachable !== false) addLog('warn', 'Server not reachable - working offline, changes stay queued')
    return
  }
  if (wasReachable === false) addLog('ok', 'Server reachable again - syncing')

  setSyncState({ syncing: true, lastError: null })
  try {
    const p = await pushAll()
    const pulled = await pullAll()
    await pushSms()
    const pushed = p.accepted + p.duplicate + p.conflict + p.rejected
    if (pushed || pulled.newEntries) {
      const text = `Synced (${reason}): pushed ${pushed} (${p.accepted} accepted, ${p.duplicate} duplicate, ${p.conflict} conflict resolved${p.rejected ? `, ${p.rejected} rejected` : ''}), received ${pulled.newEntries} new entr${pulled.newEntries === 1 ? 'y' : 'ies'}`
      addLog(p.conflict || p.rejected ? 'warn' : 'ok', text)
      await audit({ action: 'sync', ref_id: null, summary: text, before: null, after: { ...p, results: undefined, received: pulled.newEntries } })
    } else if (reason === 'manual') {
      addLog('info', 'Checked server: already up to date')
    }
    setSyncState({ lastSyncAt: nowIso() })
  } catch (e) {
    const msg = e instanceof ApiError ? e.message : String(e)
    addLog('error', `Sync stopped: ${msg}. Unsent changes stay queued and will retry.`)
    setSyncState({ lastError: msg })
    await audit({ action: 'sync_error', ref_id: null, summary: `Sync failed halfway (${msg}); will retry safely`, before: null, after: null })
  } finally {
    setSyncState({ syncing: false })
  }
}

// ---------------- automatic sync ----------------

let started = false

/** Call once at app start. */
export function startAutoSync() {
  if (started) return
  started = true
  window.addEventListener('online', () => {
    setSyncState({ browserOnline: true })
    addLog('info', 'Phone is back online')
    void syncNow('back online')
  })
  window.addEventListener('offline', () => {
    setSyncState({ browserOnline: false })
    addLog('warn', 'Phone went offline - changes will be queued')
  })
  // New change saved -> sync soon (small delay groups quick taps into one push).
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastCount = -1
  liveQuery(() => db.sync_queue.count()).subscribe({
    next: (n) => {
      if (n > lastCount && lastCount !== -1) {
        clearTimeout(timer)
        timer = setTimeout(() => void syncNow('new change'), 800)
      }
      lastCount = n
    },
  })
  setInterval(() => void syncNow('timer'), 20000)
  void syncNow('app start')
}

/**
 * Quick "is the server back?" check (used by the Chotu screen while it shows offline mode),
 * so Chotu comes back online within seconds instead of waiting for the 20 s timer.
 */
export async function recheckServer(): Promise<void> {
  const s = getSyncState()
  if (s.forcedOffline || !navigator.onLine || !hasApiKey() || s.serverReachable !== false) return
  if (await ping()) void syncNow('server reachable again')
}

/** Judge Mode: pretend there is no network (sync refuses to run). */
export function setForcedOffline(on: boolean) {
  setSyncState({ forcedOffline: on })
  addLog(on ? 'warn' : 'info', on ? 'Simulated offline ON - nothing leaves this phone' : 'Simulated offline OFF')
  if (!on) void syncNow('back online')
}

// ---------------- Judge Mode tools ----------------

function requireOnline() {
  const s = getSyncState()
  if (s.forcedOffline || !navigator.onLine) throw new Error('judge.err_offline')
}

/** Send the last pushed packet AGAIN, exactly as it was. Server must answer "duplicate". */
export async function replayLastPacket(): Promise<{ total: number; duplicates: number; results: PushResult[] }> {
  requireOnline()
  await syncNow('before replay')
  const packet = (await db.meta.get('last_packet'))?.value as Packet | undefined
  if (!packet || !packet.mutations.length) throw new Error('judge.err_nothing_sent')
  addLog('info', `Replay: resending last packet (${packet.mutations.length} change${packet.mutations.length > 1 ? 's' : ''}) unchanged`)
  const { results } = await pushPacket(packet)
  const duplicates = results.filter((r) => r.status === 'duplicate').length
  const ok = duplicates === results.length
  addLog(ok ? 'ok' : 'error', ok ? `Duplicate ignored ✓ - server stored nothing new (${duplicates}/${results.length})` : `Replay: ${duplicates}/${results.length} duplicate`)
  await audit({
    action: 'duplicate',
    ref_id: null,
    summary: `Judge Mode replay: ${duplicates} of ${results.length} change(s) answered "duplicate" - nothing counted twice`,
    before: { resent: packet.mutations.map((m) => m.mutation_id) },
    after: { statuses: results.map((r) => r.status) },
  })
  return { total: results.length, duplicates, results }
}

export type SimulatedConflict = {
  customerName: string
  thisPhone: string
  mine: EditPayload['changes']
  phoneB: EditPayload['changes']
  result: PushResult | undefined
  finalRecord: Customer | undefined
}

/**
 * Two phones edit the same customer while both are offline:
 *  - THIS phone changes credit limit (+1,000) and area.
 *  - "phone-B" changes credit limit (+2,000) and phone number, 2 seconds later.
 * phone-B's edit reaches the server first, then this phone syncs.
 * Expected: area (ours) and phone (B's) are both kept; credit limit clashes and
 * phone-B wins because its edit was later, even though ours arrived later.
 */
export async function simulateSecondPhoneEdit(): Promise<SimulatedConflict> {
  requireOnline()
  await syncNow('before simulation') // start from the same version as the server
  if ((await db.sync_queue.count()) > 0) throw new Error('judge.err_unsynced')
  const customer = (await db.customers.get('c0000000-0000-4000-8000-000000000001')) ?? (await db.customers.orderBy('name').first())
  if (!customer) throw new Error('judge.err_no_customers')

  // Under the lock, so auto-sync cannot push our edit before phone-B's lands.
  return withLock(async () => {
    const mine = await updateCustomer(customer.id, {
      credit_limit: customer.credit_limit + 1000,
      area: customer.area.endsWith(' (edited)') ? customer.area.replace(' (edited)', '') : `${customer.area} (edited)`,
    })
    if (!mine) throw new Error('err.unknown')
    const bAt = new Date(Date.parse(mine.payload.updated_at) + 2000).toISOString()
    const newPhone = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')
    const phoneB: EditPayload = {
      id: customer.id,
      base_version: customer.version,
      changes: { credit_limit: { from: customer.credit_limit, to: customer.credit_limit + 2000 }, phone: { from: customer.phone, to: newPhone } },
      updated_at: bAt,
    }
    addLog('info', `Simulation: phone-B edits ${customer.name} (credit limit, phone) and syncs first`)
    await pushPacket({ device_id: 'phone-B', mutations: [{ mutation_id: newId(), kind: 'customer_update', ref_id: customer.id, payload: phoneB, device_id: 'phone-B', created_at: bAt }] })
    await audit({ device_id: 'phone-B', action: 'customer_update', ref_id: customer.id, summary: `Simulated phone-B edit of ${customer.name} sent to server`, before: { credit_limit: customer.credit_limit, phone: customer.phone }, after: { credit_limit: phoneB.changes.credit_limit!.to, phone: newPhone } })

    // Now this phone syncs its own (older) edit -> server merges.
    const pushed = await pushAll()
    await pullAll()
    const result = pushed.results.find((r) => r.mutation_id === mine.mutationId)
    addLog(result?.status === 'conflict_resolved' ? 'ok' : 'warn', `Simulation: server answered "${result?.status ?? 'no answer'}"`)
    return {
      customerName: customer.name,
      thisPhone: await getDeviceId(),
      mine: mine.payload.changes,
      phoneB: phoneB.changes,
      result,
      finalRecord: await db.customers.get(customer.id),
    }
  })
}

export { getStats as getServerStats }
