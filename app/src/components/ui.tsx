import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

// Small shared form pieces in the galla style. Big tap targets for shopkeepers.

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-[10px] border border-brass/60 bg-kumkum px-5 text-base font-bold text-parchment shadow-[0_3px_0_#5a0012,0_6px_14px_rgb(10_2_5/0.5)] transition-transform active:translate-y-[3px] active:shadow-[0_0_0_#5a0012] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0 ${className}`}
    />
  )
}

export function BrassButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`brass flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 font-bold text-ink transition-transform active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    />
  )
}

// onPaper: the field sits on a parchment card, so the label must be dark.
export function Field({ label, hint, error, onPaper = false, children }: { label: string; hint?: string; error?: string | null; onPaper?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className={`mb-1.5 block text-sm font-semibold ${onPaper ? 'text-ink/70' : 'text-parchment-dark'}`}>{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-sm font-semibold text-[#ff9b9b]">{error}</span>
      ) : hint ? (
        <span className={`mt-1 block text-xs ${onPaper ? 'text-ink/55' : 'text-parchment-dark/60'}`}>{hint}</span>
      ) : null}
    </label>
  )
}

export function TextInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-12 w-full rounded-[10px] border-2 border-parchment-dark bg-parchment px-3.5 text-base text-ink placeholder:text-ink/40 focus:border-brass focus:outline-none ${className}`}
    />
  )
}

/** Two or more choices side by side, e.g. Credit | Cash. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[12px] bg-[#170604] p-1 shadow-[inset_0_2px_6px_rgb(0_0_0/0.7)]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 flex-1 rounded-[9px] px-3 text-base font-bold transition-colors ${
            value === o.value ? 'brass text-ink' : 'text-parchment-dark/80 hover:text-parchment'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Parchment card used for lists and forms. */
export function Paper({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-[10px] bg-parchment text-ink shadow-[0_8px_20px_rgb(10_2_5/0.5)] ${className}`}>{children}</div>
}

export function Loading() {
  return <p className="py-16 text-center text-parchment-dark/70">Opening the galla…</p>
}
