import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppShell } from './components/AppShell'
import { SunburstBackground } from './components/SunburstBackground'
import { ToastProvider } from './components/ToastProvider'
import { requestPersistentStorage } from './db/db'
import i18n, { type Language } from './i18n'
import { markOpened } from './lib/motion'
import type { Nav, Route, TabName } from './lib/routes'
import { getSavedLanguage, setLanguage } from './lib/settings'
import { ChotuScreen } from './screens/ChotuScreen'
import { CustomerScreen } from './screens/CustomerScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { HomeScreen } from './screens/HomeScreen'
import { JudgeScreen } from './screens/JudgeScreen'
import { LandingScreen } from './screens/LandingScreen'
import { LanguagePickerScreen } from './screens/LanguagePickerScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { StockScreen } from './screens/StockScreen'
import { startAutoSync } from './sync/syncEngine'
import { startAutoTransliterate } from './sync/transliterate'

const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.2, ease: 'easeOut' as const },
}

const TAB_NAMES: TabName[] = ['home', 'stock', 'chotu', 'settings']
const isTab = (r: Route): r is { name: TabName } => (TAB_NAMES as string[]).includes(r.name)

// Every open: pick a language. Then: closed box (landing) -> open box (inside screens).
// Inside screens are a simple stack; the phone's Back button pops it too.
export default function App() {
  const [phase, setPhase] = useState<'loading' | 'pick' | 'ready'>('loading')
  const [isOpen, setIsOpen] = useState(false)
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }])

  useEffect(() => {
    void requestPersistentStorage()
    startAutoSync() // push/pull now, on reconnect, after each change, every 20 s
    startAutoTransliterate() // names in Kannada/Hindi letters, whenever online
    void getSavedLanguage().then((lng) => {
      if (lng) {
        void i18n.changeLanguage(lng)
        document.documentElement.lang = lng
      }
      setPhase('pick') // the language picker shows on EVERY app open, before the box opens
    })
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
  const tab = useCallback((name: TabName) => {
    setStack([{ name }])
    window.scrollTo(0, 0)
  }, [])
  const nav: Nav = useMemo(() => ({ go, replace, back, finish, tab }), [go, replace, back, finish, tab])

  async function pickLanguage(lng: Language) {
    await setLanguage(lng)
    setPhase('ready')
  }

  function handleOpened() {
    markOpened()
    setIsOpen(true)
  }

  const route = stack[stack.length - 1]!
  const activeTab = isTab(stack[0]!) ? stack[0]!.name : null

  function renderScreen() {
    switch (route.name) {
      case 'stock':
        return <StockScreen />
      case 'chotu':
        return <ChotuScreen nav={nav} />
      case 'settings':
        return <SettingsScreen nav={nav} />
      case 'customer':
        return <CustomerScreen nav={nav} id={route.id} />
      case 'history':
        return <HistoryScreen nav={nav} />
      case 'judge':
        return <JudgeScreen nav={nav} />
      default:
        return <HomeScreen nav={nav} />
    }
  }

  if (phase === 'loading') return null

  return (
    <ToastProvider>
      {phase === 'pick' ? (
        <>
          <SunburstBackground />
          <LanguagePickerScreen onPick={(l) => void pickLanguage(l)} />
        </>
      ) : (
        <>
          {!isOpen && <SunburstBackground />}
          <AnimatePresence initial={false}>
            {isOpen ? (
              <motion.div key="open" {...fade}>
                <AppShell active={activeTab} onTab={tab}>
                  <motion.div key={`${stack.length}-${JSON.stringify(route)}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
                    {renderScreen()}
                  </motion.div>
                </AppShell>
              </motion.div>
            ) : (
              <motion.div key="landing" className="absolute inset-0" {...fade}>
                <LandingScreen onOpened={handleOpened} />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </ToastProvider>
  )
}
