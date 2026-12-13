import { resolveApiUrl } from '../lib/apiUrl'

// Talking to the sync server. URL and key come from app/.env.local (see app/.env.example).
// Default URL is "/api": the app's own address, passed on to the server by Vite (vite.config.ts),
// so it works on localhost, on a phone over Wi-Fi, and through an HTTPS tunnel.
// Note: anything in a web app can be read by its user, so this key only stops random
// callers; it is not a real secret. Per-shop login would replace it in production.
export const API_URL = resolveApiUrl(
  (import.meta.env.VITE_API_URL as string | undefined) || '/api',
  typeof location === 'undefined' ? undefined : location.hostname,
)
export const API_KEY = (import.meta.env.VITE_API_KEY as string | undefined) || ''

export const hasApiKey = () => API_KEY.length > 0

export class ApiError extends Error {
  status?: number // the server's HTTP status, if it answered
}

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(API_URL + path, {
      ...init,
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, ...init.headers },
    })
    if (!res.ok) {
      const err = new ApiError(`Server said ${res.status}${res.status === 401 ? ' (check VITE_API_KEY)' : ''}`)
      err.status = res.status
      throw err
    }
    return (await res.json()) as T
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError('Server not reachable')
  } finally {
    clearTimeout(timer)
  }
}

/** Real ping: navigator.onLine can say "online" on Wi-Fi with no internet. */
export async function ping(): Promise<boolean> {
  try {
    await call('/health', {}, 3000)
    return true
  } catch {
    return false
  }
}

export type MutationOut = { mutation_id: string; kind: string; ref_id: string; payload: unknown; device_id: string; created_at: string }
export type PushResult = {
  mutation_id: string
  status: 'accepted' | 'duplicate' | 'conflict_resolved' | 'rejected'
  server_seq?: number
  error?: string
  record?: Record<string, unknown>
  conflicts?: {
    field: string
    server: { value: unknown; device_id: string; updated_at: string }
    incoming: { value: unknown; device_id: string; updated_at: string }
    winner: string
    result: unknown
  }[]
  stock_conflicts?: { product_id: string; name: string; stock: number }[]
}
export type Packet = { device_id: string; mutations: MutationOut[] }

export const pushPacket = (p: Packet) =>
  call<{ results: PushResult[]; latest_seq: number }>('/sync/push', { method: 'POST', body: JSON.stringify(p) })

export type ServerEntry = {
  server_seq: number; txn_id: string; type: string; customer_id: string | null
  items: { product_id: string; qty: number; unit_price: number }[]
  amount: number; payment_mode: string | null; device_id: string; created_at: string; note: string | null
}
export const pullSince = (since: number) =>
  call<{ entries: ServerEntry[]; customers: Record<string, unknown>[]; products: Record<string, unknown>[]; latest_seq: number }>(
    `/sync/pull?since=${since}`,
    {},
    20000,
  )

export type ServerStats = { entries: number; customers: number; products: number; audit: number; conflicts: number; latest_seq: number }
export const getStats = () => call<ServerStats>('/stats')

/** Testing only (Settings > Testing > Reset all data): wipes the server's shop data. */
export const resetServer = () => call<{ ok: true }>('/admin/reset', { method: 'POST', body: '{}' })

/** Names in Kannada and Hindi letters (the server asks Gemini; only the names are sent). '' = no good answer. */
export const transliterateNames = (names: string[]) =>
  call<{ results: { name: string; kn: string; hi: string }[] }>('/transliterate', { method: 'POST', body: JSON.stringify({ names }) }, 30000)

/** What the phone queues for an SMS reminder sent by the server (Twilio). */
export type SmsPayload = { txn_id: string; customer_id: string; to: string; body: string; due: number }
export type SmsResult = { status: 'sent' | 'duplicate' | 'failed'; sid?: string; template?: boolean; error?: string; twilio?: { code: number | null; message: string; more_info: string | null } }
/** Throws ApiError for "try later" answers (503 retry, 409 sending, network), so the reminder stays queued. */
export const sendSms = (p: SmsPayload & { device_id: string }) => call<SmsResult>('/sms/send', { method: 'POST', body: JSON.stringify(p) }, 20000)
