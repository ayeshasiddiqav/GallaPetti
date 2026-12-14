import { HandCoins, MessageSquareText, Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BackHeader } from '../components/AppShell'
import { InvoiceView } from '../components/InvoiceView'
import { EditCustomerSheet } from '../components/EditCustomerSheet'
import { PaymentSheet } from '../components/PaymentSheet'
import { Button, Card, DueAmount } from '../components/plain'
import { ReminderSheet } from '../components/ReminderSheet'
import { UdhaarSheet } from '../components/UdhaarSheet'
import type { Entry } from '../db/types'
import { useLedger } from '../db/useLedger'
import { localeOf } from '../i18n'
import { customerHistory, getBalance } from '../lib/ledger'
import { formatMoney } from '../lib/formatMoney'
import type { Nav } from '../lib/routes'
import { useDisplayName } from '../lib/useDisplayName'

type Open = null | 'udhaar' | 'payment' | 'sms' | 'edit'

// One customer: huge due amount, three big buttons, simple history (newest first).
export function CustomerScreen({ nav, id }: { nav: Nav; id: string }) {
  const { t, i18n } = useTranslation()
  const data = useLedger()
  const dn = useDisplayName()
  const [open, setOpen] = useState<Open>(null)
  const [invoice, setInvoice] = useState<Entry | null>(null)

  const view = useMemo(() => {
    if (!data) return null
    const customer = data.customers.find((c) => c.id === id)
    if (!customer) return { customer: undefined }
    const names = new Map(data.products.map((p) => [p.id, p.name]))
    return {
      customer,
      balance: getBalance(data.entries, id),
      rows: customerHistory(data.entries, id).reverse(),
      names,
    }
  }, [data, id])

  if (!data || !view) return null
  const { customer } = view
  if (!customer) {
    return (
      <>
        <BackHeader title={t('cust.not_found')} onBack={nav.back} />
      </>
    )
  }

  const date = new Intl.DateTimeFormat(localeOf(i18n.language), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  const describe = (e: Entry) =>
    [e.items.map((i) => `${view.names!.get(i.product_id) ?? '?'} ×${i.qty}`).join(', '), e.note === 'Old due' ? '' : e.note].filter(Boolean).join(' · ')

  return (
    <>
      <BackHeader
        title={dn(customer)}
        subtitle={customer.phone || t('cust.no_phone')}
        onBack={nav.back}
        right={
          <Button tone="outline" onClick={() => setOpen('edit')} aria-label={t('cust.edit')} className="px-3">
            <Pencil size={20} aria-hidden="true" /> <span className="hidden sm:inline">{t('cust.edit')}</span>
          </Button>
        }
      />

      <Card className="px-4 py-6">
        <DueAmount balance={view.balance!} size="xl" />
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button className="min-h-16 text-xl" onClick={() => setOpen('udhaar')}>
          <Plus size={24} aria-hidden="true" /> {t('cust.udhaar')}
        </Button>
        <Button tone="peacock" className="min-h-16 text-lg leading-tight" onClick={() => setOpen('payment')}>
          <HandCoins size={24} aria-hidden="true" /> {t('cust.payment')}
        </Button>
        <Button tone="brass" className="col-span-2 min-h-14" onClick={() => setOpen('sms')}>
          <MessageSquareText size={22} aria-hidden="true" /> {t('cust.sms')}
        </Button>
      </div>

      <h3 className="mt-7 mb-2 text-lg font-bold">{t('cust.history')}</h3>
      {view.rows!.length === 0 ? (
        <Card className="p-5 text-center text-ink/60">{t('cust.no_history')}</Card>
      ) : (
        <Card>
          <ul className="divide-y divide-parchment-dark">
            {view.rows!.map(({ entry: e, change }) => (
              <li key={e.txn_id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {e.type === 'payment' && e.payment_mode === 'upi' ? t('entry.payment_upi') : t(`entry.${e.type}`)}
                    <span className="ml-2 text-[15px] font-normal text-ink/55">{date.format(new Date(e.created_at))}</span>
                  </div>
                  {describe(e) && <div className="truncate text-[15px] text-ink/70">{describe(e)}</div>}
                  {e.type === 'credit_sale' && e.items.length > 0 && (
                    <button type="button" onClick={() => setInvoice(e)} className="mt-1 min-h-10 rounded-lg border-2 border-ink/25 bg-cream px-3 text-[15px] font-semibold">
                      View Invoice
                    </button>
                  )}
                  {e.sync_status === 'pending' && <div className="mt-0.5 text-sm font-semibold text-copper">{t('cust.not_synced')}</div>}
                </div>
                <div className={`money shrink-0 text-xl font-bold ${change > 0 ? 'text-kumkum' : 'text-peacock'}`}>
                  {change > 0 ? '+' : '−'}
                  {formatMoney(Math.abs(change))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {invoice && <InvoiceView entry={invoice} customer={customer} products={data.products} allEntries={data.entries} onClose={() => setInvoice(null)} />}
      <UdhaarSheet open={open === 'udhaar'} customer={customer} data={data} onClose={() => setOpen(null)} />
      <PaymentSheet open={open === 'payment'} customer={customer} due={view.balance!} onClose={() => setOpen(null)} />
      <ReminderSheet open={open === 'sms'} customer={customer} due={view.balance!} data={data} onClose={() => setOpen(null)} />
      <EditCustomerSheet open={open === 'edit'} customer={customer} onClose={() => setOpen(null)} />
    </>
  )
}
