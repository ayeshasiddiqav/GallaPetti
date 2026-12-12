// Chotu, the shop helper. Turns what the shopkeeper said (text or voice) into a reply
// and at most ONE suggested action, using Gemini function calling.
// Important: this file NEVER saves anything. The app shows a confirm card and, only if
// the shopkeeper taps Confirm, saves the action locally (entry + sync_queue + audit_log).
import { ApiError, FunctionCallingConfigMode, GoogleGenAI, ThinkingLevel } from '@google/genai'

const LANG_NAME = { en: 'English', kn: 'Kannada (ಕನ್ನಡ script)', hi: 'Hindi (देवनागरी script)' }
const MAX_AMOUNT = 9_999_999 // same limit as the app's money inputs (7 digits)

const SYSTEM = `You are Chotu, a polite helper in an Indian kirana shop. Reply short, in the user's language. Never invent customers or amounts — use only the data given. If a name matches several customers, ask which one.`

// Every tool also carries "heard" (what the user said) and "reply" (Chotu's short answer),
// so one function call gives us transcript + reply + action together.
const common = {
  heard: { type: 'string', description: "Exactly what the user said, in the script they spoke or typed (transcript)." },
  reply: { type: 'string', description: 'One or two short, polite sentences for the shopkeeper.' },
}
const customerId = { type: 'string', description: 'The id of ONE customer from the CUSTOMERS list. Never make one up.' }
const obj = (properties, required) => ({ type: 'object', properties: { ...common, ...properties }, required: ['heard', 'reply', ...required] })

export const TOOLS = [
  { name: 'get_balance', description: 'Tell how much a customer owes (due).', parametersJsonSchema: obj({ customer_id: customerId }, ['customer_id']) },
  {
    name: 'add_udhaar',
    description: 'Write credit (udhaar) for a customer: an amount, or items from PRODUCTS (total is computed by the app), or both.',
    parametersJsonSchema: obj(
      {
        customer_id: customerId,
        amount: { type: 'integer', description: 'Rupees, only if the user said a number.' },
        items: {
          type: 'array',
          items: { type: 'object', properties: { product_id: { type: 'string' }, qty: { type: 'integer' } }, required: ['product_id', 'qty'] },
        },
        note: { type: 'string' },
      },
      ['customer_id'],
    ),
  },
  {
    name: 'add_payment',
    description: 'Record money received from a customer.',
    parametersJsonSchema: obj({ customer_id: customerId, amount: { type: 'integer' }, mode: { type: 'string', enum: ['cash', 'upi'] } }, ['customer_id', 'amount']),
  },
  {
    name: 'add_customer',
    description: 'Add a new customer.',
    parametersJsonSchema: obj({ name: { type: 'string' }, phone: { type: 'string', description: '10-digit Indian mobile, only if said.' }, old_due: { type: 'integer' } }, ['name']),
  },
  { name: 'send_reminder', description: 'Prepare a payment reminder SMS for a customer.', parametersJsonSchema: obj({ customer_id: customerId }, ['customer_id']) },
  { name: 'say', description: 'Just answer or ask a question (e.g. which customer, missing amount). No action.', parametersJsonSchema: obj({}, []) },
]

function prompt(language, customers, products) {
  return `${SYSTEM}
Rules:
- Always call exactly one tool. Use "say" when you need to ask something or cannot do it.
- The user may speak Kannada, Hindi, English or a mix. Write "reply" in ${LANG_NAME[language]}.
- Use customer_id and product_id values only from the lists below. Match names in any script (e.g. ರಮೇಶ್ / रमेश / Ramesh).
- If no customer matches, use "say" to tell the user. Do not guess.
- Nothing is saved until the shopkeeper taps Confirm. For add_udhaar, add_payment, add_customer and send_reminder, write "reply" as a short question asking to confirm (e.g. "Write ₹200 udhaar for Ramesh Naik?"). Never say it is done or saved.
- Amounts are whole rupees. Use only amounts the user said; for items the app computes the total.
- "due" > 0 means the customer owes money; < 0 means advance paid.

CUSTOMERS (id, name, due):
${JSON.stringify(customers.map((c) => [c.id, c.name, c.due]))}

PRODUCTS (id, name, stock, price):
${JSON.stringify(products.map((p) => [p.id, p.name, p.stock, p.price]))}`
}

function searchPrompt(customers) {
  return `Listen and write down only the customer name or phone number the user said. No other words.
If it clearly matches a name in this list, write that name exactly as in the list: ${JSON.stringify(customers.map((c) => c.name))}`
}

// ---------- Checking the request ----------

const isStr = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const isAmount = (v) => Number.isInteger(v) && v > 0 && v <= MAX_AMOUNT

/** Returns a clean input or an error code. Pure, so it is easy to test. */
export function checkInput(body) {
  const b = body ?? {}
  const language = ['en', 'kn', 'hi'].includes(b.language) ? b.language : 'en'
  const purpose = b.purpose === 'search' ? 'search' : 'chat'
  const text = isStr(b.text, 500) ? b.text.trim() : null
  let audio = null
  if (b.audio) {
    const ok = isStr(b.audio.data, 3_000_000) && /^[A-Za-z0-9+/=]+$/.test(b.audio.data) && /^audio\/[\w.+-]+(;.*)?$/.test(b.audio.mimeType ?? '')
    if (!ok) return { error: 'chotu_bad_input' }
    audio = { data: b.audio.data, mimeType: b.audio.mimeType.split(';')[0] } // "audio/webm;codecs=opus" -> "audio/webm"
  }
  if (!text && !audio) return { error: 'chotu_bad_input' }
  const customers = (Array.isArray(b.customers) ? b.customers : [])
    .filter((c) => isStr(c?.id, 100) && isStr(c?.name, 100) && Number.isFinite(c?.due))
    .slice(0, 2000)
    .map((c) => ({ id: c.id, name: c.name, due: Math.round(c.due) }))
  const products = (Array.isArray(b.products) ? b.products : [])
    .filter((p) => isStr(p?.id, 100) && isStr(p?.name, 100) && Number.isFinite(p?.stock) && Number.isFinite(p?.price))
    .slice(0, 2000)
    .map((p) => ({ id: p.id, name: p.name, stock: p.stock, price: p.price }))
  // Last few chat turns, so a follow-up like "Naik" (after "Which Ramesh?") makes sense.
  const history = (Array.isArray(b.history) ? b.history : [])
    .filter((h) => (h?.role === 'user' || h?.role === 'model') && isStr(h?.text, 500))
    .slice(-8)
    .map((h) => ({ role: h.role, text: h.text }))
  return { language, purpose, text, audio, customers, products, history }
}

// ---------- Checking Gemini's answer ----------

/**
 * Turns Gemini's function call into { transcript, reply, action }.
 * Anything that refers to an unknown customer/product or a bad amount is dropped
 * (action: null, error: 'chotu_unclear'), so Chotu can never invent data.
 */
export function toResult(call, input) {
  const a = call?.args ?? {}
  const transcript = typeof a.heard === 'string' ? a.heard.trim() : input.text ?? ''
  const reply = typeof a.reply === 'string' ? a.reply.trim() : ''
  const unclear = { transcript, reply: null, action: null, error: 'chotu_unclear' }
  const knownCustomer = (id) => input.customers.some((c) => c.id === id)

  switch (call?.name) {
    case 'say':
      return reply ? { transcript, reply, action: null } : unclear
    case 'get_balance':
    case 'send_reminder':
      if (!knownCustomer(a.customer_id)) return unclear
      return { transcript, reply, action: { type: call.name, customer_id: a.customer_id } }
    case 'add_payment':
      if (!knownCustomer(a.customer_id) || !isAmount(a.amount)) return unclear
      return { transcript, reply, action: { type: 'add_payment', customer_id: a.customer_id, amount: a.amount, mode: a.mode === 'upi' ? 'upi' : 'cash' } }
    case 'add_udhaar': {
      if (!knownCustomer(a.customer_id)) return unclear
      const items = Array.isArray(a.items) ? a.items : []
      const itemsOk = items.every((i) => input.products.some((p) => p.id === i?.product_id) && Number.isInteger(i?.qty) && i.qty > 0 && i.qty <= 9999)
      const hasAmount = a.amount !== undefined && a.amount !== null
      if (!itemsOk || (hasAmount && !isAmount(a.amount)) || (!hasAmount && items.length === 0)) return unclear
      const action = { type: 'add_udhaar', customer_id: a.customer_id }
      if (items.length) action.items = items.map((i) => ({ product_id: i.product_id, qty: i.qty }))
      else action.amount = a.amount
      if (isStr(a.note, 200)) action.note = a.note.trim()
      return { transcript, reply, action }
    }
    case 'add_customer': {
      if (!isStr(a.name, 60)) return unclear
      const action = { type: 'add_customer', name: a.name.trim() }
      const phone = typeof a.phone === 'string' ? a.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '') : ''
      if (/^[6-9]\d{9}$/.test(phone)) action.phone = phone
      if (isAmount(a.old_due)) action.old_due = a.old_due
      return { transcript, reply, action }
    }
    default:
      return unclear
  }
}

/** Gemini/network errors -> friendly error codes the app translates. */
export function errorCode(e) {
  if (e instanceof ApiError) {
    if (e.status === 429) return { status: 429, code: 'chotu_quota' }
    if (e.status === 401 || e.status === 403) return { status: 503, code: 'chotu_no_key' }
    if (e.status === 400) return { status: 400, code: 'chotu_bad_input' }
    if (e.status === 404) return { status: 503, code: 'chotu_bad_model' }
    if (e.status === 503) return { status: 503, code: 'chotu_busy' } // Google: "model is experiencing high demand"
    return { status: 502, code: 'chotu_failed' }
  }
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return { status: 504, code: 'chotu_slow' }
  return { status: 502, code: 'chotu_failed' }
}

/**
 * Builds the /chotu handler. `generate` can be replaced in tests so no real API call is made.
 * Returns { status, body }.
 */
export function createChotu({ apiKey, model, generate } = {}) {
  let gen = generate
  if (!gen && apiKey && model) {
    const ai = new GoogleGenAI({ apiKey })
    gen = (req) => ai.models.generateContent({ ...req, model })
  }

  return async function handle(body) {
    if (!gen) return { status: 503, body: { error: 'chotu_no_key' } }
    const input = checkInput(body)
    if (input.error) return { status: 400, body: { error: input.error } }

    const parts = []
    if (input.audio) parts.push({ inlineData: { mimeType: input.audio.mimeType, data: input.audio.data } })
    if (input.text) parts.push({ text: input.text })
    const past = input.purpose === 'chat' ? input.history.map((h) => ({ role: h.role, parts: [{ text: h.text }] })) : []
    const contents = [...past, { role: 'user', parts }]
    // Voice is much slower at Google (measured 43–62 s for a 4 s clip), text ~1 s.
    const signal = AbortSignal.timeout(input.audio ? 75_000 : 25_000)
    // Short tasks: little "thinking" keeps answers fast at the shop counter.
    const thinkingConfig = { thinkingLevel: ThinkingLevel.LOW }

    try {
      if (input.purpose === 'search') {
        const res = await gen({ contents, config: { systemInstruction: searchPrompt(input.customers), thinkingConfig, abortSignal: signal } })
        const transcript = (res.text ?? '').trim().replace(/[.।]+$/, '').slice(0, 100)
        return { status: 200, body: { transcript, reply: null, action: null } }
      }
      const res = await gen({
        contents,
        config: {
          systemInstruction: prompt(input.language, input.customers, input.products),
          tools: [{ functionDeclarations: TOOLS }],
          toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } },
          thinkingConfig,
          abortSignal: signal,
        },
      })
      return { status: 200, body: toResult(res.functionCalls?.[0], input) }
    } catch (e) {
      const { status, code } = errorCode(e)
      console.error('[chotu]', code, e?.status ?? '', String(e?.message ?? e).slice(0, 200))
      return { status, body: { error: code } }
    }
  }
}
