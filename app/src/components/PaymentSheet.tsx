import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { savePayment } from '../db/actions'
import type { Customer } from '../db/types'
import { errorText } from '../lib/errorText'
import { formatMoney } from '../lib/formatMoney'
import { checkPayment } from '../lib/ledger'
import { useToast } from '../lib/toastContext'
import { ConfirmSheet } from './ConfirmSheet'
import { Button, Choice, ErrorLine, Field, NumberInput } from './plain'
import { Sheet } from './Sheet'
import { useDisplayName } from '../lib/useDisplayName'

// Payment received: amount + Cash/UPI. More than the due? Ask before saving the
// extra as an advance (this is the fix for the "−5,364" balance bug).
export function PaymentSheet({ open, customer, due, onClose }: { open: boolean; customer: Customer; due: number; onClose: () => void }) {
  const { t } = useTranslation()
  const dn = useDisplayName()
  return (
    <Sheet open={open} title={t('pay.title', { name: dn(customer) })} onClose={onClose}>
      {open && <Body customer={customer} due={due} onDone={onClose} />}
    </Sheet>
  )
}

function Body({ customer, due, onDone }: { customer: Customer; due: number; onDone: () => void }) {
  const { t } = useTranslation()
  const dn = useDisplayName()
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<'cash' | 'upi'>('cash')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [askAdvance, setAskAdvance] = useState(0) // > 0: confirm sheet is open

  const value = Number(amount || 0)

  function trySave() {
    const check = checkPayment(due, value)
    if (!check.ok) return setError(t('err.amount'))
    if (check.advance > 0) return setAskAdvance(check.advance)
    void save()
  }

  async function save() {
    setAskAdvance(0)
    setSaving(true)
    setError(null)
    try {
      await savePayment({ customerId: customer.id, amount: value, mode })
      toast(t('pay.saved', { amount: formatMoney(value), name: dn(customer) }))
      onDone()
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex items-baseline justify-between rounded-xl bg-parchment-dark/50 px-4 py-3">
        <span className="font-semibold">{t('pay.due_now')}</span>
        <span className={`money text-2xl font-bold ${due > 0 ? 'text-kumkum' : 'text-ink/50'}`}>{formatMoney(Math.max(0, due))}</span>
      </div>
      <Field label={t('pay.amount')}>
        <NumberInput value={amount} onChange={setAmount} placeholder="0" autoFocus className="h-16 text-3xl font-bold" />
      </Field>
      {due > 0 && (
        <Button tone="outline" onClick={() => setAmount(String(due))}>
          {t('pay.full', { amount: formatMoney(due) })}
        </Button>
      )}
      <Choice label={t('pay.mode')} value={mode} onChange={setMode} options={[{ value: 'cash', label: t('pay.cash') }, { value: 'upi', label: t('pay.upi') }]} />
      <ErrorLine text={error} />
      <Button tone="peacock" disabled={value <= 0 || saving} onClick={trySave} className="min-h-14 text-lg">
        {saving ? t('common.saving') : t('pay.save')}
      </Button>

      <ConfirmSheet
        open={askAdvance > 0}
        title={t('pay.confirm_title')}
        body={t('pay.confirm_body', { amount: formatMoney(askAdvance) })}
        yes={t('pay.confirm_yes')}
        no={t('pay.confirm_no')}
        onYes={() => void save()}
        onNo={() => setAskAdvance(0)}
      />
    </div>
  )
}
