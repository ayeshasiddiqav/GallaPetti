import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type CustomerEdit, updateCustomer } from '../db/actions'
import type { Customer } from '../db/types'
import { errorText } from '../lib/errorText'
import { useToast } from '../lib/toastContext'
import { Button, ErrorLine, Field, Input, NumberInput } from './plain'
import { Sheet } from './Sheet'

// Edit name / phone. Goes through updateCustomer: version + 1, queued for sync
// (merged field by field if another phone edited too), and written to the audit log.
export function EditCustomerSheet({ open, customer, onClose }: { open: boolean; customer: Customer; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} title={t('cust.edit_title')} onClose={onClose}>
      {open && <Body customer={customer} onDone={onClose} />}
    </Sheet>
  )
}

function Body({ customer, onDone }: { customer: Customer; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  // The three spellings of the name. The ones in Kannada/Hindi letters are made automatically when
  // online, and can be corrected here.
  const [first] = useState(customer) // what the form started with: only fields the shopkeeper changed are saved
  const [name, setName] = useState(customer.name)
  const [nameKn, setNameKn] = useState(customer.name_kn ?? '')
  const [nameHi, setNameHi] = useState(customer.name_hi ?? '')
  const [phone, setPhone] = useState(customer.phone)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      // Only changed fields are sent, so a spelling that arrived from the server meanwhile is not overwritten.
      const edit: CustomerEdit = {}
      if (name !== first.name) edit.name = name
      if (nameKn !== (first.name_kn ?? '')) edit.name_kn = nameKn
      if (nameHi !== (first.name_hi ?? '')) edit.name_hi = nameHi
      if (phone !== first.phone) edit.phone = phone
      const res = await updateCustomer(customer.id, edit)
      toast(res ? t('cust.saved') : t('cust.no_change'))
      onDone()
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
        <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </Field>
      <Field label={t('cust.name_kn')}>
        <Input value={nameKn} onChange={(e) => setNameKn(e.target.value)} placeholder={t('cust.spelling_wait')} lang="kn" autoComplete="off" />
      </Field>
      <Field label={t('cust.name_hi')}>
        <Input value={nameHi} onChange={(e) => setNameHi(e.target.value)} placeholder={t('cust.spelling_wait')} lang="hi" autoComplete="off" />
      </Field>
      <p className="-mt-2 text-sm text-ink/60">{t('cust.spelling_hint')}</p>
      <Field label={t('cust.phone')}>
        <NumberInput value={phone} onChange={setPhone} maxDigits={10} placeholder={t('cust.phone_ph')} type="tel" autoComplete="off" />
      </Field>
      <ErrorLine text={error} />
      <Button type="submit" disabled={saving || !name.trim()}>
        {saving ? t('common.saving') : t('common.save')}
      </Button>
    </form>
  )
}
