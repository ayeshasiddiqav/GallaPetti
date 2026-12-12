import { Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addCustomer, saveCreditAmount, savePayment, saveSale } from '../db/actions'
import type { LedgerData } from '../db/useLedger'
import { type ChotuAction, describeAction } from '../lib/chotu'
import { errorText } from '../lib/errorText'
import { formatMoney } from '../lib/formatMoney'
import type { Nav } from '../lib/routes'
import { useToast } from '../lib/toastContext'
import { useDisplayName } from '../lib/useDisplayName'
import { ReminderSheet } from './ReminderSheet'
import { Button, DueAmount, ErrorLine } from './plain'

export type CardStatus = 'open' | 'done' | 'cancelled'

// The confirm card under Chotu's reply. Chotu NEVER saves by itself:
// only "Confirm" runs the same save functions as the normal screens
// (entry + sync_queue + audit_log). Numbers shown come from this phone's own data.
export function ChotuCard({
  action,
  status,
  onStatus,
  data,
  nav,
}: {
  action: ChotuAction
  status: CardStatus
  onStatus: (s: CardStatus) => void
  data: LedgerData
  nav: Nav
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const dn = useDisplayName()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reminderOpen, setReminderOpen] = useState(false)
  const card = describeAction(action, data.customers, data.products, data.entries)

  if (card.kind === 'missing') return <p className="rounded-xl bg-marigold/20 px-4 py-3">{t('chotu.missing')}</p>

  async function confirm() {
    setSaving(true)
    setError(null)
    try {
      if (card.kind === 'payment') {
        await savePayment({ customerId: card.customer.id, amount: card.amount, mode: card.mode })
        toast(t('pay.saved', { amount: formatMoney(card.amount), name: dn(card.customer) }))
      } else if (card.kind === 'udhaar' && action.type === 'add_udhaar') {
        if (action.items?.length) {
          const items = action.items.map((i) => ({ productId: i.product_id, qty: i.qty }))
          const res = await saveSale({ mode: 'credit', customerId: card.customer.id, items, note: card.note })
          toast(t('udhaar.saved', { amount: formatMoney(res.entry.amount), name: dn(card.customer) }))
        } else {
          const e = await saveCreditAmount({ customerId: card.customer.id, amount: card.amount, note: card.note })
          toast(t('udhaar.saved', { amount: formatMoney(e.amount), name: dn(card.customer) }))
        }
      } else if (card.kind === 'new_customer') {
        const c = await addCustomer({ name: card.name, phone: card.phone, openingDue: card.oldDue || undefined })
        toast(t('cust.added', { name: dn(c) }))
      }
      onStatus('done')
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setSaving(false)
    }
  }

  const title = {
    balance: t('chotu.card_balance'),
    reminder: t('chotu.card_reminder'),
    payment: t('chotu.card_payment'),
    udhaar: t('chotu.card_udhaar'),
    new_customer: t('chotu.card_new'),
  }[card.kind]
  const tone = card.kind === 'payment' ? 'border-peacock' : card.kind === 'udhaar' ? 'border-kumkum' : 'border-brass'

  return (
    <div className={`rounded-2xl border-2 bg-cream p-4 ${tone}`}>
      <p className="text-sm font-bold tracking-wide text-ink/60 uppercase">{title}</p>

      {card.kind === 'new_customer' ? (
        <div className="mt-1">
          <p className="text-2xl font-bold">{card.name}</p>
          {card.phone && <p className="money text-ink/70">{card.phone}</p>}
          {card.oldDue > 0 && <p className="money text-kumkum">{t('chotu.old_due', { amount: formatMoney(card.oldDue) })}</p>}
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="min-w-0 truncate text-2xl font-bold">{dn(card.customer)}</p>
          {card.kind === 'balance' || card.kind === 'reminder' ? (
            <DueAmount balance={card.due} />
          ) : (
            <p className={`money font-poster text-3xl font-normal ${card.kind === 'payment' ? 'text-peacock' : 'text-kumkum'}`}>
              {card.kind === 'payment' ? '−' : '+'}
              {formatMoney(card.amount)}
            </p>
          )}
        </div>
      )}

      {card.kind === 'payment' && (
        <p className="mt-1 text-ink/70">
          {card.mode === 'upi' ? t('pay.upi') : t('pay.cash')}
          {card.advance > 0 && <span className="money block font-bold text-peacock">{t('chotu.advance', { amount: formatMoney(card.advance) })}</span>}
        </p>
      )}
      {card.kind === 'udhaar' && card.lines.length > 0 && (
        <ul className="mt-1 text-ink/80">
          {card.lines.map((l) => (
            <li key={l.name} className="money">
              {l.name} ×{l.qty} · {formatMoney(l.qty * l.price)}
            </li>
          ))}
        </ul>
      )}
      {card.kind === 'udhaar' && card.note && <p className="mt-1 text-ink/70">{card.note}</p>}
      {card.kind === 'udhaar' && card.stockProblems.length > 0 && (
        <ErrorLine text={t('chotu.no_stock', { items: card.stockProblems.join(', ') })} />
      )}
      <ErrorLine text={error} />

      {status === 'done' && (
        <p className="mt-3 flex items-center gap-2 font-bold text-peacock">
          <Check size={22} aria-hidden="true" /> {t('chotu.saved')}
        </p>
      )}
      {status === 'cancelled' && <p className="mt-3 font-bold text-ink/50">{t('chotu.cancelled')}</p>}

      {status === 'open' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {card.kind === 'balance' ? (
            <Button tone="outline" className="flex-1" onClick={() => nav.go({ name: 'customer', id: card.customer.id })}>
              {t('chotu.open_khata')}
            </Button>
          ) : card.kind === 'reminder' ? (
            <>
              <Button tone="brass" className="flex-1" onClick={() => setReminderOpen(true)}>
                {t('chotu.open_reminder')}
              </Button>
              <Button tone="outline" onClick={() => onStatus('cancelled')}>
                {t('common.cancel')}
              </Button>
            </>
          ) : (
            <>
              <Button
                tone={card.kind === 'payment' ? 'peacock' : 'kumkum'}
                className="flex-1 text-lg"
                disabled={saving || (card.kind === 'udhaar' && (card.stockProblems.length > 0 || card.amount <= 0))}
                onClick={() => void confirm()}
              >
                {saving ? t('common.saving') : t('chotu.confirm')}
              </Button>
              <Button tone="outline" disabled={saving} onClick={() => onStatus('cancelled')}>
                {t('common.cancel')}
              </Button>
            </>
          )}
        </div>
      )}

      {card.kind === 'reminder' && (
        <ReminderSheet open={reminderOpen} customer={card.customer} due={card.due} data={data} onClose={() => setReminderOpen(false)} />
      )}
    </div>
  )
}
