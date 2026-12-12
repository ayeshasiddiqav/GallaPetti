import { Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Customer } from '../db/types'
import { formatMoney } from '../lib/formatMoney'
import { initials, maskPhone } from '../lib/format'
import { TextInput } from './ui'

// Pick a customer by typing part of the name, area or last digits of the phone.
export function CustomerPicker({ customers, balances, selectedId, onSelect, optional = false }: {
  customers: Customer[]
  balances: Map<string, number>
  selectedId: string | null
  onSelect: (id: string | null) => void
  optional?: boolean // cash sale: customer can be left empty
}) {
  const [q, setQ] = useState('')
  const selected = customers.find((c) => c.id === selectedId)

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return [] // list appears once the shopkeeper starts typing (keeps phone screens short)
    const list = customers.filter((c) => c.name.toLowerCase().includes(s) || c.area.toLowerCase().includes(s) || (s.length >= 3 && c.phone.endsWith(s)))
    return [...list].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 6)
  }, [customers, q])

  if (selected) {
    const bal = balances.get(selected.id) ?? 0
    return (
      <div className="flex items-center gap-3 rounded-[10px] bg-parchment p-3 text-ink">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rosewood-700 font-bold text-parchment">{initials(selected.name)}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{selected.name}</div>
          <div className="text-sm text-ink/60">
            {maskPhone(selected.phone)} · owes <span className="money font-semibold text-kumkum">{formatMoney(bal)}</span>
          </div>
        </div>
        <button type="button" onClick={() => onSelect(null)} aria-label="Change customer" className="flex h-10 w-10 items-center justify-center rounded-full text-ink/60 hover:bg-parchment-dark">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <div>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink/40" aria-hidden="true" />
        <TextInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={optional ? 'Customer (optional) — name or area' : 'Search customer by name or area'}
          className="pl-10"
          aria-label="Search customer"
        />
      </div>
      {q.trim() && (
      <ul className="mt-2 overflow-hidden rounded-[10px] bg-parchment text-ink">
        {matches.map((c) => (
          <li key={c.id} className="border-b border-parchment-dark last:border-b-0">
            <button type="button" onClick={() => onSelect(c.id)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-parchment-dark/50">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.name}</span>
                <span className="block text-xs text-ink/55">{c.area} · {maskPhone(c.phone)}</span>
              </span>
              <span className="money text-sm font-semibold text-kumkum">{formatMoney(balances.get(c.id) ?? 0)}</span>
            </button>
          </li>
        ))}
        {matches.length === 0 && <li className="px-3 py-3 text-sm text-ink/60">No customer found</li>}
      </ul>
      )}
    </div>
  )
}
