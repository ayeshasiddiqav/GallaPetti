import { TrayCard } from './TrayCard'

type Props = {
  creditToday: number
  creditYesterday: number
  collectedToday: number
  collectedYesterday: number
  outstanding: number
}

// The coin tray across the top of the open box: today's three key numbers,
// all computed from the ledger entries (see DashboardScreen).
export function TopTray({ creditToday, creditYesterday, collectedToday, collectedYesterday, outstanding }: Props) {
  return (
    <section aria-label="Today" className="brass rounded-[14px] p-[3px]">
      <div className="wood rounded-[11px] p-2.5 shadow-[inset_0_6px_14px_rgb(0_0_0/0.65)] sm:p-4">
        <h2 className="mb-2.5 px-1 font-poster text-lg text-brass-light sm:text-xl">Today’s galla</h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
          <TrayCard label="Credit given today" value={creditToday} valueClass="text-kumkum" change={creditToday - creditYesterday} changeLabel="vs yesterday" delay={0.15} />
          <TrayCard label="Collected today" value={collectedToday} valueClass="text-peacock" change={collectedToday - collectedYesterday} changeLabel="vs yesterday" delay={0.27} />
          <TrayCard
            label="Total udhaar outstanding"
            value={outstanding}
            valueClass="text-ink"
            change={creditToday - collectedToday}
            changeLabel="today"
            delay={0.39}
            className="col-span-2 lg:col-span-1"
          />
        </div>
      </div>
    </section>
  )
}
