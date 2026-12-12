import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { SunburstBackground } from './components/SunburstBackground'
import { SyncPill } from './components/SyncPill'
import { markOpened } from './lib/motion'
import { DashboardScreen } from './screens/DashboardScreen'
import { LandingScreen } from './screens/LandingScreen'

// Two screens for now: the closed box (landing) and the open box (dashboard).
export default function App() {
  const [isOpen, setIsOpen] = useState(false)

  function handleOpened() {
    markOpened() // next time, play the faster open animation
    setIsOpen(true)
  }

  return (
    <>
      <SunburstBackground />
      <SyncPill />
      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            <DashboardScreen onClose={() => setIsOpen(false)} />
          </motion.div>
        ) : (
          <motion.div
            key="landing"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            <LandingScreen onOpened={handleOpened} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
