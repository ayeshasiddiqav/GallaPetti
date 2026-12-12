import { BellRing, BookOpen, ChartColumn, Gavel, History, Package, Receipt, RefreshCw } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { Compartment } from '../components/Compartment'
import { DashboardHeader } from '../components/DashboardHeader'
import { LowStockStrip } from '../components/LowStockStrip'
import { NewBillFab } from '../components/NewBillFab'
import { RecentActivity } from '../components/RecentActivity'
import { TopTray } from '../components/TopTray'
import { Loading } from '../components/ui'
import { useLedger } from '../db/useLedger'
import { formatMoney } from '../lib/formatMoney'
import { dailySummary, dayKey, getAllBalances, getLowStock, monthKey, monthlySummary, sortByTime, uniqueEntries } from '../lib/ledger'
import { WEIGHTY_EASE } from '../lib/motion'
import type { Nav } from '../lib/routes'
import { relativeTime } from '../lib/time'
import { useToast } from '../lib/toastContext'
import { isOffline, useSyncState } from '../sync/syncStore'

// Each block fades up a little after the one before it.
function riseVariants(reduce: boolean | null) {
  return {
    hidden: { opacity: 0, y: reduce ? 0 : 14 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: WEIGHTY_EASE } },
  }
}

// The inside of the open galla. Every number here is computed live from the
// ledger entries in the local database (lib/ledger.ts). Only the shop name is mock.
export function DashboardScreen({ nav, onClose }: { nav: Nav; onClose: () => void }) {
  const reduce = useReducedMotion()
  const online = !isOffline(useSyncState())
  const toast = useToast()
  const data = useLedger()
  const rise = riseVariants(reduce)
  // 'Now' is read once when the dashboard opens (it re-opens after every screen change).
  const [now] = useState(() => new Date())

  const view = useMemo(() => {
    if (!data) return null
    const yesterday = new Date(now)
    yesterday.setDate(now.getDate() - 1)
    const today = dailySummary(data.entries, dayKey(now))
    const prev = dailySummary(data.entries, dayKey(yesterday))
    const month = monthlySummary(data.entries, monthKey(now))
    const balances = getAllBalances(data.entries)
    const outstanding = [...balances.values()].reduce((s, b) => s + Math.max(0, b), 0)
    const withDues = [...balances.values()].filter((b) => b > 0).length
    // Newest 5 real entries (opening stock is setup, not activity).
    const recent = sortByTime(uniqueEntries(data.entries).filter((e) => e.note !== 'Opening stock' || e.device_id !== 'seed'))
      .reverse()
      .slice(0, 5)
    return {
      today,
      prev,
      month,
      outstanding,
      withDues,
      recent,
      lowStock: getLowStock(data.products, data.entries),
      customerMap: new Map(data.customers.map((c) => [c.id, c])),
      productMap: new Map(data.products.map((p) => [p.id, p])),
    }
  }, [data, now])

  if (!data || !view) return <Loading />

  const soon = (title: string) => toast(`${title} opens in a later step`)

  const compartments = [
    { title: 'Khata', detail: `${data.customers.length} customers · ${formatMoney(view.outstanding)} due`, Icon: BookOpen, open: () => nav.go({ name: 'khata' }) },
    { title: 'Billing', detail: 'New bill', Icon: Receipt, open: () => nav.go({ name: 'billing' }) },
    {
      title: 'Stock',
      detail: 'All items stocked',
      badge: view.lowStock.length > 0 ? `${view.lowStock.length} low-stock item${view.lowStock.length > 1 ? 's' : ''}` : undefined,
      Icon: Package,
      open: () => nav.go({ name: 'stock' }),
    },
    {
      title: 'Sync',
      detail: !online ? 'Offline · saved on this phone' : data.pendingCount > 0 ? `${data.pendingCount} waiting to sync` : 'All synced',
      Icon: RefreshCw,
      open: () => nav.go({ name: 'judge' }),
    },
    { title: 'History', detail: data.lastAudit ? `Last action ${relativeTime(data.lastAudit.at)}` : 'No actions yet', Icon: History, open: () => nav.go({ name: 'history' }) },
    { title: 'Reminders', detail: `${view.withDues} customers with dues`, Icon: BellRing, open: () => soon('Reminders') },
    { title: 'Summary', detail: `This month ${formatMoney(view.month.sales)} sales`, Icon: ChartColumn, open: () => soon('Summary') },
    { title: 'Judge Mode', detail: 'Demo controls', Icon: Gavel, highlight: true, open: () => nav.go({ name: 'judge' }) },
  ]

  return (
    <main className="min-h-svh p-2 sm:p-5">
      {/* Inner wall of the box: wood with a brass rim */}
      <div className="brass mx-auto max-w-6xl rounded-[14px] p-[3px]">
        <motion.div
          className="wood relative min-h-[calc(100svh-1rem-6px)] rounded-[11px] px-3 pt-4 pb-28 shadow-[inset_0_14px_30px_rgb(10_2_5/0.75)] sm:min-h-[calc(100svh-2.5rem-6px)] sm:px-6 sm:pt-6 sm:pb-8"
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: reduce ? 0 : 0.06, delayChildren: 0.05 } } }}
        >
          <motion.div variants={rise}>
            <DashboardHeader onClose={onClose} />
          </motion.div>

          <motion.div variants={rise}>
            <TopTray
              creditToday={view.today.creditGiven}
              creditYesterday={view.prev.creditGiven}
              collectedToday={view.today.collected}
              collectedYesterday={view.prev.collected}
              outstanding={view.outstanding}
            />
          </motion.div>

          <motion.div variants={rise} className="mt-5 sm:mt-7">
            <h2 className="mb-2.5 px-1 font-poster text-lg text-brass-light sm:text-xl">Compartments</h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {compartments.map(({ open, ...c }) => (
                <Compartment key={c.title} {...c} onOpen={open} />
              ))}
            </div>
          </motion.div>

          <motion.div variants={rise} className="mt-6 grid grid-cols-1 gap-4 sm:mt-8 lg:grid-cols-5 lg:gap-5">
            <div className="min-w-0 lg:col-span-3">
              <RecentActivity entries={view.recent} customers={view.customerMap} products={view.productMap} onOpenCustomer={(id) => nav.go({ name: 'customer', id })} />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <LowStockStrip items={view.lowStock} onOpen={() => nav.go({ name: 'stock' })} />
            </div>
          </motion.div>
        </motion.div>
      </div>

      <NewBillFab onClick={() => nav.go({ name: 'billing' })} />
    </main>
  )
}
