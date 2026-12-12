import { useState } from 'react'
import { addCustomer, LedgerError } from '../db/actions'
import type { Customer } from '../db/types'
import { Field, PrimaryButton, TextInput } from './ui'

// Form to add a new customer to the khata.
export function AddCustomerForm({ onSaved }: { onSaved: (c: Customer) => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [area, setArea] = useState('')
  const [limit, setLimit] = useState('2000')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    setError(null)
    setSaving(true)
    try {
      const c = await addCustomer({ name, phone, area, creditLimit: Number(limit || 0) })
      onSaved(c)
    } catch (e) {
      setError(e instanceof LedgerError ? e.message : 'Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field label="Name">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="off" placeholder="e.g. Ravi Kumar" />
      </Field>
      <Field label="Mobile number" hint="Optional. Shown masked in lists.">
        <TextInput value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" maxLength={10} placeholder="10 digits" />
      </Field>
      <Field label="Area">
        <TextInput value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Vidyanagar" />
      </Field>
      <Field label="Credit limit (₹)">
        <TextInput value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
      </Field>
      {error && <p className="rounded-[8px] bg-kumkum/90 px-3 py-2 font-semibold text-parchment">{error}</p>}
      <PrimaryButton type="submit" disabled={saving} className="w-full">
        Save customer
      </PrimaryButton>
    </form>
  )
}
