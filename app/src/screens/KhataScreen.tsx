import { IndianRupee, Search, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AddCustomerForm } from '../components/AddCustomerForm'
import { Modal } from '../components/Modal'
import { ScreenShell } from '../components/ScreenShell'
import { BrassButton, Loading, TextInput } from '../components/ui'
import { useLedger } from '../db/useLedger'
import { formatMoney } from '../lib/formatMoney'
import { initials, maskPhone } from '../lib/format'
import { getAllBalances } from '../lib/ledger'
import type { Nav } from '../lib/routes'
import { useToast } from '../lib/toastContext'

// Khata: every customer with their live balance (computed from entries).
export function KhataScreen({ nav }: { nav: Nav }) {
  const data = useLedger()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const balances = useMemo(() => (data ? getAllBalances(data.entries) : new Map<string, number>()), [data])
  const pendingByCustomer = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of data?.entries ?? []) if (e.sync_status === 'pending' && e.customer_id) m.set(e.customer_id, (m.get(e.customer_id) ?? 0) + 1)
    return m
  }, [data])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const all = data?.customers ?? []
    const filtered = s
      ? all.filter((c) => c.name.toLowerCase().includes(s) || c.area.toLowerCase().includes(s) || (s.length >= 3 && c.phone.endsWith(s)))
      : all
    // Biggest dues first, then by name.
    return [...filtered].sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0) || a.name.localeCompare(b.name))
  }, [data, q, balances])

  const totalDue = [...balances.values()].reduce((s, b) => s + Math.max(0, b), 0)

  return (
    <ScreenShell
      title="Khata"
      subtitle={data ? `${data.customers.length} customers · ${formatMoney(totalDue)} due` : undefined}
      onBack={nav.back}
      actions={
        <>
          <BrassButton onClick={() => nav.go({ name: 'payment' })} className="flex-1 sm:flex-none">
            <IndianRupee size={18} aria-hidden="true" /> Record payment
          </BrassButton>
          <BrassButton onClick={() => setAdding(true)} className="flex-1 sm:flex-none">
            <UserPlus size={18} aria-hidden="true" /> Add customer
          </BrassButton>
        </>
      }
    >
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="relative mb-3">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink/40" aria-hidden="true" />
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, area or last digits of phone" className="pl-10" aria-label="Search customers" />
          </div>

          <ul className="ledger-paper overflow-hidden rounded-[10px] text-ink shadow-[0_10px_24px_rgb(10_2_5/0.55)]">
            {list.map((c) => {
              const bal = balances.get(c.id) ?? 0
              const pending = pendingByCustomer.get(c.id) ?? 0
              return (
                <li key={c.id} className="border-b border-parchment-dark/80 last:border-b-0">
                  <button type="button" onClick={() => nav.go({ name: 'customer', id: c.id })} className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-parchment-dark/40 sm:px-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rosewood-700 text-sm font-bold text-parchment">{initials(c.name)}</span>
                    <span className="min-w-0 flex-1 pl-2">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-semibold">{c.name}</span>
                        {pending > 0 && <span className="shrink-0 rounded-full bg-marigold/20 px-2 py-0.5 text-[0.68rem] font-bold text-copper">{pending} pending</span>}
                      </span>
                      <span className="block truncate text-sm text-ink/55">{c.area} · {maskPhone(c.phone)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`money block font-bold ${bal > 0 ? 'text-kumkum' : 'text-peacock'}`}>{formatMoney(Math.abs(bal))}</span>
                      <span className="block text-[0.68rem] font-semibold tracking-wide text-ink/50 uppercase">{bal > 0 ? 'Due' : bal < 0 ? 'Advance' : 'Settled'}</span>
                    </span>
                  </button>
                </li>
              )
            })}
            {list.length === 0 && <li className="px-4 py-6 text-center text-ink/60">No customer matches “{q}”</li>}
          </ul>
        </>
      )}

      <Modal open={adding} title="Add customer" onClose={() => setAdding(false)}>
        <AddCustomerForm
          onSaved={(c) => {
            setAdding(false)
            toast(`${c.name} added to the khata`)
            nav.go({ name: 'customer', id: c.id })
          }}
        />
      </Modal>
    </ScreenShell>
  )
}
