// Talking to the sync server. URL and key come from app/.env.local (see app/.env.example).
// Note: anything in a web app can be read by its user, so this key only stops random
// callers; it is not a real secret. Per-shop login would replace it in production.
const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:4000'
const API_KEY = (import.meta.env.VITE_API_KEY as string | undefined) || ''

export const hasApiKey = () => API_KEY.length > 0

export class ApiError extends Error {}

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(API_URL + path, {
      ...init,
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, ...init.headers },
    })
    if (!res.ok) throw new ApiError(`Server said ${res.status}${res.status === 401 ? ' (check VITE_API_KEY)' : ''}`)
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
