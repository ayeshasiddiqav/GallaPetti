// Chotu helpers with no database or network, so they can be tested.
// - chotuContext: the small shop snapshot sent to the server (names, dues, stock, prices; never phones).
// - describeAction: turns Chotu's suggestion into what the confirm card shows, using the
//   phone's OWN live data (so the numbers on the card are never the AI's numbers).
import type { Customer, Entry, Product } from '../db/types'
import { checkPayment, checkStock, getAllBalances, getAllStock } from './ledger.ts'
import { displayName } from './names.ts'

export type ChotuAction =
  | { type: 'get_balance'; customer_id: string }
  | { type: 'send_reminder'; customer_id: string }
  | { type: 'add_payment'; customer_id: string; amount: number; mode: 'cash' | 'upi' }
  | { type: 'add_udhaar'; customer_id: string; amount?: number; items?: { product_id: string; qty: number }[]; note?: string }
  | { type: 'add_customer'; name: string; phone?: string; old_due?: number }

export type ChotuReply = { transcript: string; reply: string | null; action: ChotuAction | null; error?: string }

/**
 * What the app sends to /chotu besides the question. No phone numbers (privacy).
 * Names are sent in the chosen language's script, so Chotu's reply spells them the same way the screen does.
 */
export function chotuContext(customers: Customer[], products: Product[], entries: Entry[], lang = 'en') {
  const balances = getAllBalances(entries)
  const stock = getAllStock(entries)
  return {
    customers: customers.map((c) => ({ id: c.id, name: displayName(c, lang), due: balances.get(c.id) ?? 0 })),
    products: products.map((p) => ({ id: p.id, name: p.name, stock: stock.get(p.id) ?? 0, price: p.price })),
  }
}

export type CardLine = { name: string; qty: number; price: number }
export type ActionCard =
  | { kind: 'missing' } // the customer/product is not on this phone (any more)
  | { kind: 'balance'; customer: Customer; due: number }
  | { kind: 'reminder'; customer: Customer; due: number }
  | { kind: 'payment'; customer: Customer; due: number; amount: number; mode: 'cash' | 'upi'; advance: number }
  | { kind: 'udhaar'; customer: Customer; due: number; amount: number; lines: CardLine[]; note?: string; stockProblems: string[] }
  | { kind: 'new_customer'; name: string; phone?: string; oldDue: number }

/** Builds the confirm card from live local data. Pure. */
export function describeAction(action: ChotuAction, customers: Customer[], products: Product[], entries: Entry[]): ActionCard {
  if (action.type === 'add_customer') return { kind: 'new_customer', name: action.name, phone: action.phone, oldDue: action.old_due ?? 0 }

  const customer = customers.find((c) => c.id === action.customer_id)
  if (!customer) return { kind: 'missing' }
  const due = getAllBalances(entries).get(customer.id) ?? 0

  switch (action.type) {
    case 'get_balance':
      return { kind: 'balance', customer, due }
    case 'send_reminder':
      return { kind: 'reminder', customer, due }
    case 'add_payment': {
      const check = checkPayment(due, action.amount)
      if (!check.ok) return { kind: 'missing' }
      return { kind: 'payment', customer, due, amount: action.amount, mode: action.mode, advance: check.advance }
    }
    case 'add_udhaar': {
      const items = action.items ?? []
      if (items.length === 0) return { kind: 'udhaar', customer, due, amount: action.amount ?? 0, lines: [], note: action.note, stockProblems: [] }
      const lines: CardLine[] = []
      for (const i of items) {
        const p = products.find((x) => x.id === i.product_id)
        if (!p) return { kind: 'missing' }
        lines.push({ name: p.name, qty: i.qty, price: p.price })
      }
      // Same stock rule as the Udhaar screen: never sell more than we have.
      const stock = getAllStock(entries)
      const problems = checkStock(entries, products, items.map((i) => ({ product_id: i.product_id, qty: i.qty, unit_price: 0 })))
      const stockProblems = problems.map((x) => `${products.find((p) => p.id === x.productId)?.name ?? ''}: ${Math.max(0, stock.get(x.productId) ?? 0)}`)
      const amount = lines.reduce((sum, l) => sum + l.qty * l.price, 0)
      return { kind: 'udhaar', customer, due, amount, lines, note: action.note, stockProblems }
    }
  }
}

/** 'chotu_quota' -> 'chotu.err_quota'; offline has its own sentence. */
export function chotuErrorKey(code: string): string {
  if (code === 'chotu_offline') return 'chotu.offline'
  const known = ['no_key', 'quota', 'busy', 'slow', 'failed', 'bad_input', 'unclear', 'mic', 'bad_model', 'empty']
  const short = code.replace(/^chotu_/, '')
  return known.includes(short) ? `chotu.err_${short}` : 'chotu.err_failed'
}
