import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatMoney } from '../lib/formatMoney'

// Plain, big, readable building blocks for the inside screens.
// Every button is at least 48px tall (easy to tap). Colours are brand accents only:
// kumkum = money owed / main action, peacock = money received, brass = highlight.

type Tone = 'kumkum' | 'peacock' | 'brass' | 'outline'

const TONES: Record<Tone, string> = {
  kumkum: 'bg-kumkum text-parchment shadow-[0_3px_0_#5a0012]',
  peacock: 'bg-peacock text-parchment shadow-[0_3px_0_#073a2c]',
  brass: 'brass text-ink shadow-[0_3px_0_#7d5524]',
  outline: 'border-2 border-ink/25 bg-cream text-ink',
}

export function Button({ tone = 'kumkum', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-[17px] font-bold transition-transform active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 disabled:active:translate-y-0 ${TONES[tone]} ${className}`}
    />
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-semibold text-ink/80">{label}</span>
      {children}
      {error ? <span className="mt-1.5 block font-semibold text-kumkum">{error}</span> : hint ? <span className="mt-1 block text-[15px] text-ink/60">{hint}</span> : null}
    </label>
  )
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-14 w-full rounded-xl border-2 border-parchment-dark bg-cream px-4 text-lg text-ink placeholder:text-ink/40 focus:border-brass focus:outline-none ${className}`}
    />
  )
}

/** Digits only (amounts, quantities, phone). Opens the number keypad on phones. */
/** maxDigits: 7 for money (up to ₹99,99,999), 10 for a phone number. */
export function NumberInput({ value, onChange, maxDigits = 7, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void; maxDigits?: number }) {
  return <Input {...props} value={value} inputMode="numeric" onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, maxDigits))} className={`money ${props.className ?? ''}`} />
}

/** Two or more choices side by side (tabs, Cash / UPI). */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-parchment-dark/70 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-12 flex-1 rounded-lg px-3 font-bold transition-colors ${value === o.value ? 'bg-rosewood-700 text-parchment shadow' : 'text-ink/70'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A customer's balance: red when they owe, green when they paid in advance, grey when zero. */
export function DueAmount({ balance, size = 'md' }: { balance: number; size?: 'md' | 'xl' }) {
  const { t } = useTranslation()
  const tone = balance > 0 ? 'text-kumkum' : balance < 0 ? 'text-peacock' : 'text-ink/45'
  const label = balance > 0 ? t('due.due') : balance < 0 ? t('due.advance') : t('due.settled')
  if (size === 'xl') {
    return (
      <div className="text-center">
        <div className={`text-base font-bold tracking-wide uppercase ${tone}`}>{label}</div>
        <div className={`money font-poster text-6xl leading-tight font-normal ${tone}`}>{formatMoney(Math.abs(balance))}</div>
      </div>
    )
  }
  return (
    <div className="shrink-0 text-right">
      <div className={`money text-2xl leading-tight font-bold ${tone}`}>{formatMoney(Math.abs(balance))}</div>
      <div className={`text-sm font-semibold ${tone}`}>{label}</div>
    </div>
  )
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-2xl border border-parchment-dark bg-cream shadow-[0_2px_8px_rgb(90_35_24/0.08)] ${className}`}>{children}</div>
}

export function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <p role="alert" className="rounded-xl bg-kumkum/10 px-4 py-3 font-semibold text-kumkum">
      {text}
    </p>
  )
}
