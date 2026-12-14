import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import type { Customer, Entry, Product } from '../db/types'
import { amountInWords, invoiceNumber, invoiceTotals } from '../lib/invoice'
import { useShopName } from '../lib/settings'

const rs = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })

// Tax invoice for one itemised bill. Display only (English), amounts come from the saved entry.
// When printing, the rest of the app is hidden so only the invoice is on the page.
export function InvoiceView({ entry, customer, products, allEntries, onClose }: { entry: Entry; customer: Customer; products: Product[]; allEntries: Entry[]; onClose: () => void }) {
  const shop = useShopName()
  const names = new Map(products.map((p) => [p.id, p.name]))
  const tt = invoiceTotals(entry)
  const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(entry.created_at))

  return createPortal(
    <div className="invoice-overlay fixed inset-0 z-[100] overflow-auto bg-parchment p-4 text-ink">
      <style>{`@media print { #root { display: none !important } .invoice-overlay { position: static !important; overflow: visible !important } .no-print { display: none !important } }`}</style>
      <div className="no-print mx-auto mb-4 flex max-w-2xl gap-3">
        <button type="button" onClick={() => window.print()} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-kumkum px-5 text-[17px] font-bold text-parchment">
          <Printer size={22} aria-hidden="true" /> Print / Save as PDF
        </button>
        <button type="button" onClick={onClose} aria-label="Close invoice" className="flex min-h-12 w-14 items-center justify-center rounded-xl border-2 border-ink/25 bg-cream">
          <X size={24} aria-hidden="true" />
        </button>
      </div>

      <div className="mx-auto max-w-2xl rounded-xl border-2 border-ink/70 bg-white p-6 text-[16px]">
        <h1 className="text-center text-2xl font-bold tracking-widest">TAX INVOICE</h1>
        <p className="mt-1 text-center text-xl font-semibold">{shop || 'Galla Petti'}</p>

        <div className="mt-4 flex justify-between gap-4 border-y border-ink/30 py-2">
          <div>
            <div>Invoice No: <b>{invoiceNumber(allEntries, entry.txn_id)}</b></div>
            <div>Date: {date}</div>
          </div>
          <div className="text-right">
            <div className="text-ink/60">Billed to</div>
            <b>{customer.name}</b>
          </div>
        </div>

        <table className="mt-4 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-ink/70 text-left">
              <th className="py-1">Item</th>
              <th className="py-1 text-right">Qty</th>
              <th className="py-1 text-right">Rate</th>
              <th className="py-1 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {entry.items.map((i, k) => (
              <tr key={k} className="border-b border-ink/15">
                <td className="py-1">{names.get(i.product_id) ?? 'Item'}</td>
                <td className="py-1 text-right">{i.qty}</td>
                <td className="py-1 text-right">{rs(i.unit_price)}</td>
                <td className="py-1 text-right">{rs(i.qty * i.unit_price)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 ml-auto grid max-w-xs gap-1">
          <Row label="Subtotal" value={rs(tt.subtotal)} />
          <Row label={`CGST ${tt.pct}%`} value={rs(tt.cgst)} />
          <Row label={`SGST ${tt.pct}%`} value={rs(tt.sgst)} />
          <div className="border-t-2 border-ink/70 pt-1">
            <Row label="Grand Total" value={rs(tt.grand)} bold />
          </div>
        </div>

        <p className="mt-4">
          <b>Amount in words:</b> {amountInWords(tt.grand)}
        </p>
        <p className="mt-6 text-center text-sm text-ink/60">Computer-generated invoice</p>
      </div>
    </div>,
    document.body,
  )
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'text-xl font-bold' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}
