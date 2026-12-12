import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { SunburstBackground } from './components/SunburstBackground'
import { ToastProvider } from './components/ToastProvider'
import { requestPersistentStorage } from './db/db'
import { markOpened } from './lib/motion'
import type { Nav, Route } from './lib/routes'
import { BillingScreen } from './screens/BillingScreen'
import { CustomerScreen } from './screens/CustomerScreen'
import { DashboardScreen } from './screens/DashboardScreen'
import { KhataScreen } from './screens/KhataScreen'
import { LandingScreen } from './screens/LandingScreen'
import { PaymentScreen } from './screens/PaymentScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { JudgeScreen } from './screens/JudgeScreen'
import { StockScreen } from './screens/StockScreen'
import { startAutoSync } from './sync/syncEngine'

const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.35, ease: 'easeOut' as const },
}

// Closed box (landing) -> open box (dashboard + inner screens).
// Inner screens are a simple stack; the phone's Back button pops it too.
export default function App() {
  const [isOpen, setIsOpen] = useState(false)
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }])

  useEffect(() => {
    void requestPersistentStorage()
    startAutoSync() // push/pull now, on reconnect, after each change, every 20 s
  }, [])

  // Phone/browser Back button -> previous screen.
  useEffect(() => {
    const onPop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const go = useCallback((r: Route) => {
    window.history.pushState({ galla: true }, '')
    setStack((s) => [...s, r])
    window.scrollTo(0, 0)
  }, [])
  const replace = useCallback((r: Route) => {
    setStack((s) => [...s.slice(0, -1), r])
    window.scrollTo(0, 0)
  }, [])
  const back = useCallback(() => {
    if (stack.length > 1) window.history.back() // popstate handler pops the stack
  }, [stack.length])
  const finish = useCallback(
    (r: Route) => {
      const under = stack[stack.length - 2]
      if (under && JSON.stringify(under) === JSON.stringify(r)) window.history.back()
      else replace(r)
    },
    [stack, replace],
  )
  const nav: Nav = useMemo(() => ({ go, replace, back, finish }), [go, replace, back, finish])

  function handleOpened() {
    markOpened() // next time, play the faster open animation
    setIsOpen(true)
  }

  function close() {
    setStack([{ name: 'home' }])
    setIsOpen(false)
  }

  const route = stack[stack.length - 1]!

  function renderScreen() {
    switch (route.name) {
      case 'home':
        return <DashboardScreen nav={nav} onClose={close} />
      case 'khata':
        return <KhataScreen nav={nav} />
      case 'customer':
        return <CustomerScreen nav={nav} id={route.id} />
      case 'billing':
        return <BillingScreen nav={nav} customerId={route.customerId} />
      case 'payment':
        return <PaymentScreen nav={nav} customerId={route.customerId} />
      case 'stock':
        return <StockScreen nav={nav} />
      case 'history':
        return <HistoryScreen nav={nav} />
      case 'judge':
        return <JudgeScreen nav={nav} />
    }
  }

  return (
    <ToastProvider>
      <SunburstBackground />
      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div key="open" {...fade}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`${stack.length}-${JSON.stringify(route)}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                {renderScreen()}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div key="landing" className="absolute inset-0" {...fade}>
            <LandingScreen onOpened={handleOpened} />
          </motion.div>
        )}
      </AnimatePresence>
    </ToastProvider>
  )
}
