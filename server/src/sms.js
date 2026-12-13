// POST /sms/send: sends a payment reminder SMS from the server, through Twilio.
//
// Idempotent on txn_id: the phone gives every reminder a unique txn_id. The first request
// claims that txn_id in sms_log BEFORE calling Twilio, so a retried or replayed request
// can never send the same reminder twice. Answers:
//   200 { status: 'sent', sid }              Twilio accepted it
//   200 { status: 'duplicate', sid }         already sent earlier (nothing sent again)
//   200 { status: 'failed', error }          will never work as is (e.g. unverified trial number)
//   503 { status: 'retry', error }           try again later (network, Twilio busy)
//   409 { status: 'sending' }                the same txn_id is being sent right now
// A failed answer also carries Twilio's own words: twilio: { code, message, more_info }.
// Twilio TRIAL accounts reject custom text (error 572006). If TWILIO_TRIAL_TEMPLATE is set in
// server/.env (e.g. "sms_account_alerts"), that template name is sent as the SMS body instead of our
// custom text, and the answer carries template: true. The custom text stays in the app. Not set = custom text.
// Privacy: only the last 4 digits of the phone are stored, never the message text.
import twilio from 'twilio'

const MAX_BODY = 1000
const STALE_MS = 2 * 60_000 // a "sending" row this old: we can't know if Twilio sent it, so never resend

/** "98450 12345", "+91 98450-12345", "09845012345" -> "+919845012345". Anything else -> null. */
export function toIndianE164(raw) {
  if (typeof raw !== 'string') return null
  let d = raw.replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null
}

// Twilio error codes (https://www.twilio.com/docs/api/errors) -> our friendly codes.
// These never succeed by trying again, so the reminder is marked failed.
const PERMANENT = {
  21608: 'sms_unverified', // trial account: the number is not verified
  572002: 'sms_unverified', // trial account: "add the 'to' number as a verified recipient" (seen live, Dec 2026)
  21211: 'sms_bad_phone', // invalid 'To' number
  21614: 'sms_bad_phone', // 'To' is not a mobile number
  21612: 'sms_bad_phone', // 'To' can't be reached from this 'From'
  21408: 'sms_region', // sending to India not enabled in Twilio geo permissions
  21610: 'sms_blocked', // the customer replied STOP
  20003: 'sms_setup', // wrong SID / auth token
  21606: 'sms_setup', // 'From' number can't send SMS
  21659: 'sms_setup', // 'From' is not a Twilio number
  21212: 'sms_setup', // invalid 'From' number
}

/** Twilio's answer -> { error, retry }. */
export function twilioError(httpStatus, code) {
  if (PERMANENT[code]) return { error: PERMANENT[code], retry: false }
  if (httpStatus === 401) return { error: 'sms_setup', retry: false }
  if (httpStatus === 429 || httpStatus >= 500 || !httpStatus) return { error: 'sms_busy', retry: true }
  return { error: 'sms_failed', retry: false }
}

/**
 * Sends one SMS with the official `twilio` package. `client` can be replaced in tests.
 * Returns { ok, sid } or { ok: false, httpStatus, code, message, moreInfo } (Twilio's own error).
 */
export function createTwilioSender({ sid, token, from, client }) {
  if (!sid || !token || !from) return null
  const api = client ?? twilio(sid, token, { timeout: 15_000 })
  return async function send(to, body) {
    try {
      const m = await api.messages.create({ to, from, body })
      return { ok: true, sid: m.sid }
    } catch (e) {
      // RestException (Twilio said no): status, code, message, moreInfo. Anything else: network trouble.
      return { ok: false, httpStatus: e?.status ?? 0, code: e?.code ?? null, message: String(e?.message ?? e), moreInfo: e?.moreInfo ?? null }
    }
  }
}

function checkInput(b) {
  const ok = b && typeof b.txn_id === 'string' && b.txn_id.length >= 8 && b.txn_id.length <= 64 && typeof b.body === 'string' && b.body.trim() && b.body.length <= MAX_BODY
  if (!ok) return null
  return {
    txn_id: b.txn_id,
    customer_id: typeof b.customer_id === 'string' ? b.customer_id : null,
    device_id: typeof b.device_id === 'string' ? b.device_id : null,
    to: b.to,
    body: b.body.trim(),
  }
}

export const cleanTemplate = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null)

function audit(db, action, input, summary, after) {
  db.prepare('INSERT INTO audit_log (at,device_id,action,ref_id,summary,before,after) VALUES (?,?,?,?,?,?,?)').run(
    new Date().toISOString(), input.device_id, action, input.txn_id, summary, null, JSON.stringify(after),
  )
}

/** Builds the handler. `send` is null when Twilio keys are missing. Returns { status, body }. */
export function createSms({ db, send, template = null }) {
  const trialTemplate = cleanTemplate(template)
  const get = db.prepare('SELECT * FROM sms_log WHERE txn_id = ?')
  const setStatus = db.prepare('UPDATE sms_log SET status = ?, twilio_sid = ?, error = ?, updated_at = ? WHERE txn_id = ?')

  function finish(input, last4, status, sid, error, detail) {
    setStatus.run(status, sid ?? null, error ?? null, new Date().toISOString(), input.txn_id)
    if (detail) db.prepare('UPDATE sms_log SET detail = ? WHERE txn_id = ?').run(JSON.stringify(detail), input.txn_id)
    if (status === 'sent') audit(db, 'reminder_sent', input, `SMS reminder sent via Twilio to …${last4}${trialTemplate ? ' (trial template)' : ''}`, { channel: 'twilio', to: `…${last4}`, sid, ...(trialTemplate ? { template: trialTemplate } : {}) })
    if (status === 'failed') audit(db, 'reminder_failed', input, `SMS reminder to …${last4} failed (${error})`, { channel: 'twilio', to: `…${last4}`, error, twilio: detail ?? null })
  }

  return async function handle(body) {
    const input = checkInput(body)
    if (!input) return { status: 400, body: { status: 'failed', error: 'sms_bad_input' } }
    const to = toIndianE164(input.to)
    const last4 = to ? to.slice(-4) : String(input.to ?? '').replace(/\D/g, '').slice(-4)

    // Claim the txn_id (better-sqlite3 is synchronous, so check + insert can't interleave).
    const claim = db.transaction(() => {
      const row = get.get(input.txn_id)
      const now = new Date().toISOString()
      if (!row) {
        db.prepare('INSERT INTO sms_log (txn_id,customer_id,to_last4,status,device_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run(
          input.txn_id, input.customer_id, last4, 'sending', input.device_id, now, now,
        )
        return { go: true }
      }
      if (row.status === 'sent') return { answer: { status: 200, body: { status: 'duplicate', sid: row.twilio_sid } } }
      if (row.status === 'failed') return { answer: { status: 200, body: { status: 'failed', error: row.error, ...(row.detail ? { twilio: JSON.parse(row.detail) } : {}) } } }
      if (row.status === 'sending') {
        if (Date.now() - Date.parse(row.updated_at) < STALE_MS) return { answer: { status: 409, body: { status: 'sending' } } }
        return { stale: true }
      }
      setStatus.run('sending', null, null, now, input.txn_id) // 'retry' -> try again now
      return { go: true }
    })()
    if (claim.answer) return claim.answer
    if (claim.stale) {
      finish(input, last4, 'failed', null, 'sms_unknown')
      return { status: 200, body: { status: 'failed', error: 'sms_unknown' } }
    }

    if (!to) {
      finish(input, last4, 'failed', null, 'sms_bad_phone')
      return { status: 200, body: { status: 'failed', error: 'sms_bad_phone' } }
    }
    if (!send) {
      finish(input, last4, 'failed', null, 'sms_not_setup')
      return { status: 200, body: { status: 'failed', error: 'sms_not_setup' } }
    }

    let res
    try {
      res = await send(to, trialTemplate ?? input.body) // trial account: the template name replaces our text
    } catch (e) {
      res = { ok: false, httpStatus: 0, code: null, message: String(e?.message ?? e) }
    }
    if (res.ok) {
      finish(input, last4, 'sent', res.sid)
      return { status: 200, body: { status: 'sent', sid: res.sid, ...(trialTemplate ? { template: true } : {}) } }
    }
    const { error, retry } = twilioError(res.httpStatus, res.code)
    // Twilio's exact words, passed on as they are (the message may name the 'To' number, which the phone already has).
    const detail = { code: res.code ?? null, message: String(res.message ?? '').slice(0, 300), more_info: res.moreInfo ?? null }
    console.error('[sms]', error, res.httpStatus, detail.code ?? '', detail.message.slice(0, 120))
    if (retry) {
      setStatus.run('retry', null, error, new Date().toISOString(), input.txn_id)
      return { status: 503, body: { status: 'retry', error, twilio: detail } }
    }
    finish(input, last4, 'failed', null, error, detail)
    return { status: 200, body: { status: 'failed', error, twilio: detail } }
  }
}
