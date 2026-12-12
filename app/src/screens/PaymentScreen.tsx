import { useMemo, useState } from 'react'
import { CustomerPicker } from '../components/CustomerPicker'
import { ScreenShell } from '../components/ScreenShell'
import { BrassButton, Field, Loading, Paper, PrimaryButton, Segmented, TextInput } from '../components/ui'
import { LedgerError, savePayment } from '../db/actions'
import { useLedger } from '../db/useLedger'
import { formatMoney } from '../lib/formatMoney'
import { getAllBalances } from '../lib/ledger'
import type { Nav } from '../lib/routes'
import { useToast } from '../lib/toastContext'

// Record money received against a customer's udhaar (cash or UPI).
export function PaymentScreen({ nav, customerId }: { nav: Nav; customerId?: string }) {
  const data = useLedger()
  const toast = useToast()
  const [selected, setSelected] = useState<string | null>(customerId ?? null)
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<'cash' | 'upi'>('cash')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const balances = useMemo(() => (data ? getAllBalances(data.entries) : new Map<string, number>()), [data])
  const customer = data?.customers.find((c) => c.id === selected)
  const due = balances.get(selected ?? '') ?? 0
  const value = Number(amount || 0)

  async function save() {
    if (!selected || !customer) return
    setError(null)
    setSaving(true)
    try {
      await savePayment({ customerId: selected, amount: value, mode, note })
      toast(`${formatMoney(value)} received from ${customer.name}. New balance ${formatMoney(due - value)}`)
      nav.finish({ name: 'customer', id: selected })
    } catch (e) {
      setError(e instanceof LedgerError ? e.message : 'Could not save the payment. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ScreenShell title="Record payment" subtitle="Money received against udhaar" onBack={nav.back}>
      {!data ? (
        <Loading />
      ) : (
        <div className="mx-auto max-w-xl space-y-4">
          <div>
            <h2 className="mb-2 font-poster text-lg text-brass-light">Customer</h2>
            <CustomerPicker customers={data.customers} balances={balances} selectedId={selected} onSelect={setSelected} />
          </div>

          {customer && (
            <Paper className="space-y-4 p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-ink/60 uppercase">Currently due</span>
                <span className="money text-2xl font-bold text-kumkum">{formatMoney(due)}</span>
              </div>
              <div>
                <Field onPaper label="Amount received (₹)">
                  <TextInput value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" autoFocus className="money text-2xl font-bold" />
                </Field>
              </div>
              {due > 0 && (
                <BrassButton onClick={() => setAmount(String(due))} className="w-full">
                  Full amount {formatMoney(due)}
                </BrassButton>
              )}
              <Segmented label="Paid by" value={mode} onChange={setMode} options={[{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }]} />
              <div>
                <Field onPaper label="Note (optional)">
                  <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. part payment" />
                </Field>
              </div>
              {value > 0 && (
                <p className={`text-right text-sm ${value > due ? 'font-semibold text-copper' : 'text-ink/60'}`}>
                  New balance {formatMoney(due - value)}
                  {value > due && ' · more than due, saved as advance'}
                </p>
              )}
              {error && <p role="alert" className="rounded-[8px] bg-kumkum px-3 py-2 font-semibold text-parchment">{error}</p>}
              <PrimaryButton onClick={() => void save()} disabled={value <= 0 || saving} className="w-full">
                Save payment
              </PrimaryButton>
            </Paper>
          )}
        </div>
      )}
    </ScreenShell>
  )
}
