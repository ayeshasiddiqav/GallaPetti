import { MOCK_TODAY } from '../lib/mockData'
import { CountUp } from './CountUp'

// Brass-edged tray across the top of the open box with today's numbers.
// ⚠ Numbers are MOCK for now (see lib/mockData.ts), and the UI says so.
export function TopTray() {
  const tiles = [
    { label: 'Credit given', value: MOCK_TODAY.creditGiven, color: 'text-kumkum' },
    { label: 'Collected', value: MOCK_TODAY.collected, color: 'text-peacock' },
    { label: 'Cash in hand', value: MOCK_TODAY.cashInHand, color: 'text-ink' },
  ]

  return (
    <section aria-label="Today" className="brass rounded-[10px] p-[3px]">
      <div className="rounded-[8px] bg-rosewood-900 p-3 shadow-[inset_0_4px_10px_rgb(0_0_0/0.6)] sm:p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="font-poster text-lg text-brass-light sm:text-xl">Today</h2>
          <span className="rounded-full border border-marigold/70 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-marigold uppercase">
            Sample numbers
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {tiles.map((t, i) => (
            <div
              key={t.label}
              className="rounded-[6px] bg-parchment px-2 py-2.5 text-center shadow-[0_2px_0_var(--color-parchment-dark),0_4px_10px_rgb(18_3_10/0.5)] sm:px-4 sm:py-4"
            >
              <div className="text-[0.7rem] font-semibold tracking-wide text-ink/70 uppercase sm:text-sm">{t.label}</div>
              <div className={`mt-1 text-lg font-bold sm:text-3xl ${t.color}`}>
                <CountUp value={t.value} delay={0.15 + i * 0.12} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
