import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Loader2, MessageCircle, MessageSquareText, Send, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { logReminder, queueSms, updateCustomer } from '../db/actions'
import { db } from '../db/db'
import type { Customer } from '../db/types'
import type { LedgerData } from '../db/useLedger'
import { errorText } from '../lib/errorText'
import { formatMoney } from '../lib/formatMoney'
import { isIOS, lastItems, lastPurchaseDate, reminderDate, smsLink, upiLink, whatsappLink } from '../lib/reminder'
import { isOffline, useSyncState } from '../sync/syncStore'
import { useToast } from '../lib/toastContext'
import { Button, ErrorLine, Field, NumberInput } from './plain'
import { Sheet } from './Sheet'
import { useDisplayName } from '../lib/useDisplayName'

// Payment reminder: an editable message in the chosen language (name, shop, due,
// last few items, polite request, SIMULATED UPI link). Send by SMS app, WhatsApp, or Copy.
// Each send is written to the audit log as "reminder_sent".
export function ReminderSheet({ open, customer, due, data, onClose }: { open: boolean; customer: Customer; due: number; data: LedgerData; onClose: () => void }) {
  const { t } = useTranslation()
  const dn = useDisplayName()
  // The real shop name from Settings. undefined = still loading: wait for it, so the
  // first message never goes out with an empty or placeholder shop name.
  const shop = useLiveQuery(async () => String((await db.meta.get('shop_name'))?.value ?? '').trim(), [])
  return (
    <Sheet open={open} title={t('sms.title', { name: dn(customer) })} onClose={onClose}>
      {open && shop !== undefined && <Body customer={customer} due={due} data={data} shop={shop} />}
    </Sheet>
  )
}

function Body({ customer, due, data, shop }: { customer: Customer; due: number; data: LedgerData; shop: string }) {
  const { t, i18n } = useTranslation()
  const dn = useDisplayName()
  const toast = useToast()
  const items = lastItems(data.entries, data.products, customer.id)
  const [message, setMessage] = useState(() => {
    const last = lastPurchaseDate(data.entries, customer.id)
    const vars = {
      name: dn(customer),
      shop,
      amount: formatMoney(due),
      last: last ? t('sms.last', { date: reminderDate(last, i18n.language) }) : '',
      items: items.length ? t('sms.items', { list: items.join(', ') }) : '',
    }
    // With no shop name set, use the version of the message that has no shop in it.
    const body = shop ? t('sms.text', vars) : t('sms.text_noshop', vars)
    const upi = shop ? t('sms.upi_shop', { shop, link: upiLink(shop, due) }) : t('sms.upi', { link: upiLink('Galla Petti', due) })
    return body + '\n' + upi
  })
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const offline = isOffline(useSyncState())
  // SMS sent by the server (Twilio): follow this reminder's txn_id in the audit log.
  const [txn, setTxn] = useState<string | null>(null)
  const smsState = useLiveQuery(async () => {
    if (!txn) return null
    const rows = await db.audit_log.where('ref_id').equals(txn).toArray()
    const done = rows.find((r) => r.action === 'reminder_sent' || r.action === 'reminder_failed')
    if (!done) return { s: 'waiting' as const }
    if (done.action === 'reminder_sent') return { s: 'sent' as const, template: (done.after as { template?: boolean } | null)?.template === true }
    const a = done.after as { error?: string; twilio?: { code: number | null; message: string } | null } | null
    return { s: 'failed' as const, error: a?.error ?? 'sms_failed', twilio: a?.twilio ?? null }
  }, [txn])

  if (due <= 0) return <p className="pb-2 text-lg">{t('sms.no_due', { name: dn(customer) })}</p>

  // No phone saved: ask for one first (saved as a normal, logged customer edit).
  if (!customer.phone) {
    return (
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await updateCustomer(customer.id, { phone })
            setError(null)
          } catch (err) {
            setError(errorText(t, err))
          }
        }}
      >
        <p className="text-lg">{t('sms.no_phone')}</p>
        <Field label={t('cust.phone')}>
          <NumberInput value={phone} onChange={setPhone} maxDigits={10} placeholder={t('cust.phone_ph')} type="tel" autoFocus />
        </Field>
        <ErrorLine text={error} />
        <Button type="submit" disabled={phone.length !== 10}>
          {t('sms.save_phone')}
        </Button>
      </form>
    )
  }

  const sent = (channel: 'sms' | 'whatsapp' | 'copy') => void logReminder({ customerId: customer.id, channel, due, message })
  const linkClass = 'flex min-h-14 items-center justify-center gap-2 rounded-xl px-5 text-lg font-bold transition-transform active:translate-y-[2px]'

  async function sendFromShop() {
    try {
      setError(null)
      setTxn(await queueSms({ customerId: customer.id, message, due }))
    } catch (err) {
      setError(errorText(t, err))
    }
  }
  const failKey = (code: string) => (['sms_unverified', 'sms_bad_phone', 'sms_region', 'sms_blocked', 'sms_setup', 'sms_not_setup', 'sms_unknown'].includes(code) ? `sms.err_${code.slice(4)}` : 'sms.err_failed')

  return (
    <div className="grid gap-4">
      <Field label={t('sms.message')}>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={7} className="w-full rounded-xl border-2 border-parchment-dark bg-cream p-3 text-[17px] leading-relaxed text-ink focus:border-brass focus:outline-none" />
      </Field>
      <p className="text-sm text-ink/60">{t('sms.upi_note')}</p>
      {!shop && <p className="text-sm font-semibold text-ink/70">{t('sms.shop_hint')}</p>}

      {/* Main way: the shop's server sends the SMS (Twilio). Works offline too: it waits in the queue. */}
      <Button className="min-h-14 text-lg" disabled={!message.trim() || (!!txn && smsState?.s !== 'failed')} onClick={() => void sendFromShop()}>
        <Send size={22} aria-hidden="true" /> {t('sms.send_server')}
      </Button>
      {smsState && (
        <p role="status" className={`-mt-1 flex items-start gap-2 rounded-xl px-4 py-3 text-lg ${smsState.s === 'failed' ? 'bg-kumkum/10 text-kumkum' : smsState.s === 'sent' ? 'bg-peacock/10 text-peacock' : 'bg-marigold/20'}`}>
          {smsState.s === 'sent' && <Check size={24} className="mt-0.5 shrink-0" aria-hidden="true" />}
          {smsState.s === 'waiting' && (offline ? <WifiOff size={24} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Loader2 size={24} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />)}
          <span>
            {smsState.s === 'sent' && ('template' in smsState && smsState.template ? t('sms.sent_template') : t('sms.sent_server'))}
            {smsState.s === 'waiting' && (offline ? t('sms.queued_offline') : t('sms.sending'))}
            {smsState.s === 'failed' && (
              <>
                {t(failKey(smsState.error))}
                {smsState.twilio?.message && (
                  <span className="block text-sm break-words text-ink/70">
                    Twilio{smsState.twilio.code ? ` ${smsState.twilio.code}` : ''}: {smsState.twilio.message}
                  </span>
                )}
                <span className="block text-base text-ink/70">{t('sms.use_fallback')}</span>
              </>
            )}
          </span>
        </p>
      )}
      <ErrorLine text={error} />

      {/* Fallback: send from this phone's own SMS app / WhatsApp, or copy. */}
      <p className="font-bold text-ink/70">{t('sms.or_phone')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <a href={smsLink(customer.phone, message, isIOS(navigator.userAgent))} onClick={() => sent('sms')} className={`${linkClass} border-2 border-kumkum bg-cream text-kumkum`}>
          <MessageSquareText size={22} aria-hidden="true" /> {t('sms.send_sms')}
        </a>
        <a href={whatsappLink(customer.phone, message)} target="_blank" rel="noreferrer" onClick={() => sent('whatsapp')} className={`${linkClass} bg-peacock text-parchment`}>
          <MessageCircle size={22} aria-hidden="true" /> {t('sms.whatsapp')}
        </a>
        <Button
          tone="outline"
          className="min-h-14"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message)
              sent('copy')
              toast(t('sms.copied'))
            } catch {
              toast(t('err.unknown'))
            }
          }}
        >
          <Copy size={20} aria-hidden="true" /> {t('sms.copy')}
        </Button>
      </div>
    </div>
  )
}
