// Calls our own server's /chotu route. The Gemini key lives only on the server;
// the app never talks to Google directly.
import { API_KEY, API_URL } from '../sync/api'
import type { ChotuReply } from './chotu'

export { chotuErrorKey } from './chotu'

/** code is a translation key suffix, e.g. 'chotu_quota' -> t('chotu.err_quota'). */
export class ChotuError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

export type ChotuRequest = {
  text?: string
  audio?: { data: string; mimeType: string }
  language: string
  purpose?: 'chat' | 'search'
  customers: { id: string; name: string; due: number }[]
  products?: { id: string; name: string; stock: number; price: number }[]
  history?: { role: 'user' | 'model'; text: string }[]
}

export async function askChotu(body: ChotuRequest): Promise<ChotuReply> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), body.audio ? 80_000 : 30_000) // server waits up to 75 s for voice
  try {
    const res = await fetch(API_URL + '/chotu', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': API_KEY },
      body: JSON.stringify(body),
    })
    const json = (await res.json().catch(() => ({}))) as Partial<ChotuReply> & { error?: string }
    if (!res.ok) {
      const code = typeof json.error === 'string' && json.error.startsWith('chotu_') ? json.error : res.status === 401 ? 'chotu_no_key' : 'chotu_failed'
      throw new ChotuError(code)
    }
    return { transcript: json.transcript ?? '', reply: json.reply ?? null, action: json.action ?? null, error: json.error }
  } catch (e) {
    if (e instanceof ChotuError) throw e
    if (ctrl.signal.aborted) throw new ChotuError('chotu_slow')
    throw new ChotuError('chotu_offline') // server or internet not reachable
  } finally {
    clearTimeout(timer)
  }
}
