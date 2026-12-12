import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addCustomer } from '../db/actions'
import type { Customer } from '../db/types'
import { errorText } from '../lib/errorText'
import { Button, ErrorLine, Field, Input, NumberInput } from './plain'
import { Sheet } from './Sheet'

// New customer: name (required), phone (optional), old due (optional).
// Old due is saved as an "opening_balance" entry, so it counts in the balance.
export function NewCustomerSheet({ open, initial, onClose, onSaved }: { open: boolean; initial: string; onClose: () => void; onSaved: (c: Customer) => void }) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} title={t('cust.new_title')} onClose={onClose}>
      {/* key: a fresh, empty form every time the sheet opens */}
      {open && <Form key={initial} initial={initial} onSaved={onSaved} />}
    </Sheet>
  )
}

function Form({ initial, onSaved }: { initial: string; onSaved: (c: Customer) => void }) {
  const { t } = useTranslation()
  const startsWithDigit = /^\d/.test(initial)
  const [name, setName] = useState(startsWithDigit ? '' : initial)
  const [phone, setPhone] = useState(startsWithDigit ? initial.replace(/\D/g, '').slice(0, 10) : '')
  const [oldDue, setOldDue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      onSaved(await addCustomer({ name, phone, openingDue: Number(oldDue || 0) }))
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field label={t('cust.name')}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('cust.name_ph')} autoFocus={!startsWithDigit} autoComplete="off" />
      </Field>
      <Field label={t('cust.phone')}>
        <NumberInput value={phone} onChange={setPhone} maxDigits={10} placeholder={t('cust.phone_ph')} type="tel" autoComplete="off" />
      </Field>
      <Field label={t('cust.old_due')} hint={t('cust.old_due_hint')}>
        <NumberInput value={oldDue} onChange={setOldDue} placeholder="0" />
      </Field>
      <ErrorLine text={error} />
      <Button type="submit" disabled={saving || !name.trim()}>
        {saving ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  )
}
