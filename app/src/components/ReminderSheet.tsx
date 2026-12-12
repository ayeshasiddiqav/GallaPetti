import { Copy, MessageCircle, MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { logReminder, updateCustomer } from '../db/actions'
import type { Customer } from '../db/types'
import type { LedgerData } from '../db/useLedger'
import { errorText } from '../lib/errorText'
import { formatMoney } from '../lib/formatMoney'
import { isIOS, lastItems, smsLink, upiLink, whatsappLink } from '../lib/reminder'
import { useShopName } from '../lib/settings'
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
  return (
    <Sheet open={open} title={t('sms.title', { name: dn(customer) })} onClose={onClose}>
      {open && <Body customer={customer} due={due} data={data} />}
    </Sheet>
  )
}

function Body({ customer, due, data }: { customer: Customer; due: number; data: LedgerData }) {
  const { t } = useTranslation()
  const dn = useDisplayName()
  const toast = useToast()
  const shopName = useShopName()
  const shop = shopName || t('top.default_shop')
  const items = lastItems(data.entries, data.products, customer.id)
  const [message, setMessage] = useState(
    () =>
      t('sms.text', { name: dn(customer), shop, amount: formatMoney(due), items: items.length ? t('sms.items', { list: items.join(', ') }) : '' }) +
      '\n' +
      t('sms.upi', { link: upiLink(shop, due) }),
  )
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)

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

  return (
    <div className="grid gap-4">
      <Field label={t('sms.message')}>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={7} className="w-full rounded-xl border-2 border-parchment-dark bg-cream p-3 text-[17px] leading-relaxed text-ink focus:border-brass focus:outline-none" />
      </Field>
      <p className="text-sm text-ink/60">{t('sms.upi_note')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <a href={smsLink(customer.phone, message, isIOS(navigator.userAgent))} onClick={() => sent('sms')} className={`${linkClass} bg-kumkum text-parchment`}>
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
