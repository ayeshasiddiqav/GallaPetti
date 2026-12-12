import { TrendingDown, TrendingUp } from 'lucide-react'
import { formatMoney } from '../lib/formatMoney'
import { CountUp } from './CountUp'

type Props = {
  label: string
  value: number
  valueClass: string // colour of the amount
  change: number // + or − vs the comparison day
  changeLabel: string // e.g. "vs yesterday"
  delay: number
  className?: string
}

// One coin-tray well holding a parchment slip with an amount that counts up.
export function TrayCard({ label, value, valueClass, change, changeLabel, delay, className = '' }: Props) {
  const up = change >= 0
  const Trend = up ? TrendingUp : TrendingDown
  return (
    <div
      className={`rounded-[12px] bg-[#170604] p-1.5 shadow-[inset_0_3px_8px_rgb(0_0_0/0.75),inset_0_-1px_0_rgb(232_199_122/0.15)] ${className}`}
    >
      <div className="h-full rounded-[8px] bg-parchment px-3 py-3 shadow-[0_2px_0_var(--color-parchment-dark),0_6px_12px_rgb(10_2_5/0.5)] sm:px-4 sm:py-4">
        <div className="text-[0.7rem] font-semibold tracking-wide text-ink/65 uppercase sm:text-xs">{label}</div>
        <div className={`mt-1 text-2xl font-bold sm:text-[2rem] ${valueClass}`}>
          <CountUp value={value} delay={delay} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-1 text-xs font-medium text-ink/60 sm:text-sm">
          <Trend size={14} aria-hidden="true" className={up ? 'text-copper' : 'text-peacock'} />
          <span className="money">
            {up ? '+' : '−'}
            {formatMoney(Math.abs(change))}
          </span>
          <span>{changeLabel}</span>
        </div>
      </div>
    </div>
  )
}
