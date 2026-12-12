import { BellRing, BookOpen, ChartColumn, Gavel, History, Lock, Package, Receipt, RefreshCw } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Compartment } from '../components/Compartment'
import { PaperSlipToast } from '../components/PaperSlipToast'
import { TopTray } from '../components/TopTray'
import { WEIGHTY_EASE } from '../lib/motion'

const COMPARTMENTS = [
  { title: 'Khata', subtitle: 'Customer credit', Icon: BookOpen },
  { title: 'Billing', subtitle: 'Sell items', Icon: Receipt },
  { title: 'Stock', subtitle: 'Items & alerts', Icon: Package },
  { title: 'Sync', subtitle: 'Phones in step', Icon: RefreshCw },
  { title: 'History', subtitle: 'Audit trail', Icon: History },
  { title: 'Reminders', subtitle: 'Ask for dues', Icon: BellRing },
  { title: 'Summary', subtitle: 'Day & month', Icon: ChartColumn },
  { title: 'Judge Mode', subtitle: 'Demo controls', Icon: Gavel, highlight: true },
]

// The inside of the open galla: a brass-rimmed wooden box holding the
// top tray and the eight compartments.
export function DashboardScreen({ onClose }: { onClose: () => void }) {
  const reduce = useReducedMotion()
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  function showSoon(title: string) {
    setToast(`${title} opens in a later step`)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2200)
  }

  return (
    <main className="min-h-svh p-2 sm:p-5">
      {/* Inner wall of the box: wood with a brass rim */}
      <div className="brass mx-auto max-w-6xl rounded-[12px] p-[3px]">
        <div className="wood relative min-h-[calc(100svh-1rem-6px)] rounded-[10px] px-3 pt-4 pb-24 shadow-[inset_0_14px_30px_rgb(10_2_5/0.75)] sm:min-h-[calc(100svh-2.5rem-6px)] sm:px-6 sm:pt-6">
          <header className="mb-5 flex items-center gap-3 pr-32 sm:mb-7">
            <h1 className="poster-title text-[2.1rem] [text-shadow:1px_1px_0_var(--color-ink),2px_2px_0_var(--color-ink),3px_3px_0_var(--color-kumkum),4px_4px_0_var(--color-kumkum)] sm:text-5xl">
              Galla Petti
            </h1>
          </header>

          <TopTray />

          <motion.div
            className="mt-5 grid grid-cols-2 gap-3 sm:mt-7 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: reduce ? 0 : 0.045, delayChildren: 0.1 } } }}
          >
            {COMPARTMENTS.map((c) => (
              <motion.div
                key={c.title}
                variants={{
                  hidden: { opacity: 0, y: reduce ? 0 : 14 },
                  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: WEIGHTY_EASE } },
                }}
              >
                <Compartment {...c} onOpen={() => showSoon(c.title)} />
              </motion.div>
            ))}
          </motion.div>

          <div className="mt-6 flex justify-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="brass flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold text-ink transition-transform active:translate-y-[2px]"
            >
              <Lock size={16} aria-hidden="true" />
              Close galla
            </button>
          </div>
        </div>
      </div>

      <PaperSlipToast message={toast} />
    </main>
  )
}
