// Live sync status + the sync log that Judge Mode shows. Kept in memory (the
// permanent record is the audit_log table). React reads it with useSyncState().
import { useSyncExternalStore } from 'react'

export type LogLine = { id: number; at: string; tone: 'info' | 'ok' | 'warn' | 'error'; text: string }

export type SyncState = {
  syncing: boolean
  browserOnline: boolean
  serverReachable: boolean | null // null = not checked yet
  forcedOffline: boolean // Judge Mode "Simulate offline"
  lastSyncAt: string | null
  lastError: string | null
  log: LogLine[]
}

let state: SyncState = {
  syncing: false,
  browserOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  serverReachable: null,
  forcedOffline: false,
  lastSyncAt: null,
  lastError: null,
  log: [],
}
const listeners = new Set<() => void>()
let nextLogId = 1

export function getSyncState() {
  return state
}

export function setSyncState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function addLog(tone: LogLine['tone'], text: string) {
  const line: LogLine = { id: nextLogId++, at: new Date().toISOString(), tone, text }
  setSyncState({ log: [line, ...state.log].slice(0, 120) })
}

/** true when we should not even try the network. */
export function isOffline(s: SyncState = state) {
  return s.forcedOffline || !s.browserOnline || s.serverReachable === false
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribe, getSyncState)
}
