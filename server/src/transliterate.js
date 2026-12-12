// POST /transliterate: writes a person's name in Kannada and Hindi (Devanagari) letters.
// This is TRANSLITERATION (same sound, other script), not translation: "Ramesh" -> "ರಮೇಶ್" / "रमेश".
// Only the names are sent to Gemini (no phone numbers, no money). Nothing is saved here.
import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import { errorCode } from './chotu.js'

const MAX_NAMES = 30
const MAX_LEN = 80

// What a good answer may contain: only letters of that script, spaces and . ' -
const KN = /^[ಀ-೿‌‍\s.'’-]+$/
const HI = /^[ऀ-ॿ‌‍\s.'’-]+$/

const SYSTEM = `You transliterate Indian personal names between scripts. Transliterate, never translate: keep the sound of the name.
For each name give (1) the name written in Kannada script and (2) the name written in Devanagari script (as used for Hindi).
Return ONLY the names in those scripts. No explanations, no extra words, no quotes. If the name is already in one of the scripts, return it unchanged for that script.`

const SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: { name: { type: 'string' }, kn: { type: 'string' }, hi: { type: 'string' } },
    required: ['name', 'kn', 'hi'],
  },
}

/** Accepts { name } or { names: [] }. Returns { names } (cleaned) or { error }. */
export function checkNames(body) {
  const raw = Array.isArray(body?.names) ? body.names : typeof body?.name === 'string' ? [body.name] : null
  if (!raw || raw.length === 0 || raw.length > MAX_NAMES) return { error: 'bad_input' }
  const names = []
  for (const n of raw) {
    if (typeof n !== 'string') return { error: 'bad_input' }
    const name = n.normalize('NFC').trim().replace(/\s+/g, ' ')
    if (!name || name.length > MAX_LEN) return { error: 'bad_input' }
    names.push(name)
  }
  return { names }
}

/** One answer line -> { kn, hi }. A script that fails the check becomes '' (the app then keeps the original name). */
export function cleanAnswer(item) {
  const take = (v, re) => {
    const s = typeof v === 'string' ? v.normalize('NFC').trim().replace(/\s+/g, ' ') : ''
    return s && s.length <= MAX_LEN && re.test(s) ? s : ''
  }
  return { kn: take(item?.kn, KN), hi: take(item?.hi, HI) }
}

/** Builds the handler. `generate` can be replaced in tests (no real API call). Returns { status, body }. */
export function createTransliterate({ apiKey, model, generate } = {}) {
  let gen = generate
  if (!gen && apiKey && model) {
    const ai = new GoogleGenAI({ apiKey })
    gen = (req) => ai.models.generateContent({ ...req, model })
  }

  return async function handle(body) {
    if (!gen) return { status: 503, body: { error: 'chotu_no_key' } }
    const input = checkNames(body)
    if (input.error) return { status: 400, body: { error: input.error } }

    try {
      const ask = async (names) => {
        const res = await gen({
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(names) }] }],
          config: {
            systemInstruction: SYSTEM,
            responseMimeType: 'application/json',
            responseJsonSchema: SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: AbortSignal.timeout(25_000),
          },
        })
        let items
        try {
          items = JSON.parse(res.text ?? '[]')
        } catch {
          return null
        }
        if (!Array.isArray(items)) return null
        // Match each answer to the name asked (by name, else by position), so a shuffled or short answer can't mix people up.
        return names.map((name, i) => {
          const hit = items.find((x) => typeof x?.name === 'string' && x.name.normalize('NFC').trim() === name) ?? (items.length === names.length ? items[i] : undefined)
          return { name, ...cleanAnswer(hit) }
        })
      }

      const results = await ask(input.names)
      if (!results) return { status: 502, body: { error: 'chotu_failed' } }
      // Gemini sometimes adds extra text to one answer (we then drop it). Ask once more for just those names.
      const redo = results.filter((r) => !r.kn || !r.hi).map((r) => r.name)
      if (redo.length) {
        const second = await ask(redo).catch(() => null)
        for (const r of results) {
          const again = second?.find((x) => x.name === r.name)
          if (again) {
            r.kn = r.kn || again.kn
            r.hi = r.hi || again.hi
          }
        }
      }
      return { status: 200, body: Array.isArray(body?.names) ? { results } : { kn: results[0].kn, hi: results[0].hi } }
    } catch (e) {
      const { status, code } = errorCode(e)
      console.error('[transliterate]', code, e?.status ?? '', String(e?.message ?? e).slice(0, 200))
      return { status, body: { error: code } }
    }
  }
}
