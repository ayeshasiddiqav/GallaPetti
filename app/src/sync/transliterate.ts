// Fills in name_kn / name_hi (the customer's name in Kannada and Hindi letters).
//
// There is no separate queue: the queue IS the database. Any customer whose name_kn or
// name_hi is empty still needs its spelling. So:
//  - saved while offline  -> stays empty, nothing is lost, even if the app is closed;
//  - back online / app start / every 30 s / right after a customer is added -> this runs
//    and asks the server (/transliterate, which asks Gemini) for all missing names at once.
// Each answer is saved with updateCustomer(), so it is an ordinary edit: version + 1,
// a sync_queue row (other phones get it) and an audit_log row (before -> after).
import { liveQuery } from 'dexie'
import { updateCustomer } from '../db/actions'
import { db } from '../db/db'
import type { Customer } from '../db/types'
import { ApiError, hasApiKey, transliterateNames } from './api'
import { addLog, getSyncState, isOffline } from './syncStore'

const BATCH = 30 // names per request (server limit)
const needsSpelling = (c: Customer) => !c.name_kn || !c.name_hi

const tried = new Set<string>() // `${id}|${name}` that got no usable answer: do not ask again this session
let running = false
let pausedUntil = 0

/** Ask for every missing spelling. Returns how many customers were updated. Never throws. */
export async function fillMissingSpellings(): Promise<number> {
  if (running || Date.now() < pausedUntil || isOffline(getSyncState()) || !hasApiKey()) return 0
  running = true
  let updated = 0
  try {
    const todo = (await db.customers.toArray()).filter((c) => needsSpelling(c) && !tried.has(`${c.id}|${c.name}`))
    for (let i = 0; i < todo.length; i += BATCH) {
      const chunk = todo.slice(i, i + BATCH)
      const names = [...new Set(chunk.map((c) => c.name))]
      const { results } = await transliterateNames(names)
      const byName = new Map(results.map((r) => [r.name, r]))
      for (const c of chunk) {
        const r = byName.get(c.name)
        // Re-read: the shopkeeper may have edited this customer while we waited.
        const now = await db.customers.get(c.id)
        if (!now || now.name !== c.name) continue
        const edit: { name_kn?: string; name_hi?: string } = {}
        if (!now.name_kn && r?.kn) edit.name_kn = r.kn // never overwrite a spelling already there
        if (!now.name_hi && r?.hi) edit.name_hi = r.hi
        if (!edit.name_kn && !edit.name_hi) {
          tried.add(`${c.id}|${c.name}`)
          continue
        }
        if (await updateCustomer(c.id, edit)) updated++
        if ((!now.name_kn && !edit.name_kn) || (!now.name_hi && !edit.name_hi)) tried.add(`${c.id}|${c.name}`) // one script had no good answer
      }
    }
    if (updated) addLog('ok', `Names written in Kannada and Hindi letters for ${updated} customer${updated > 1 ? 's' : ''}`)
  } catch (e) {
    // Network trouble: just try again later. A server/Gemini problem: wait before the next try.
    if (e instanceof ApiError && e.status) {
      const noKey = e.status === 503 || e.status === 401
      pausedUntil = Date.now() + (noKey ? 5 * 60_000 : 60_000)
      addLog('warn', `Could not write names in Kannada/Hindi (${e.message}); will try again later`)
    }
  } finally {
    running = false
  }
  return updated
}

let started = false

/** Call once at app start (next to startAutoSync). */
export function startAutoTransliterate() {
  if (started) return
  started = true
  let timer: ReturnType<typeof setTimeout> | undefined
  const soon = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(() => void fillMissingSpellings(), ms)
  }
  // A customer was added/synced without spellings -> fill soon (this is the "right after saving" case).
  liveQuery(() => db.customers.filter(needsSpelling).count()).subscribe({ next: (n) => n > 0 && soon(500) })
  window.addEventListener('online', () => soon(2000)) // back online: the offline ones get done
  setInterval(() => soon(0), 30_000)
}
