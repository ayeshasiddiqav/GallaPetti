import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { GallaPettiBox } from '../components/GallaPettiBox'
import { PosterTitle } from '../components/PosterTitle'
import { ScreenFrame } from '../components/ScreenFrame'
import { useTranslation } from 'react-i18next'
import { SyncDot } from '../components/SyncDot'
import { WEIGHTY_EASE } from '../lib/motion'

// Landing: the closed galla petti. Tap it -> latch flips, lid opens,
// camera zooms into the box, then the parent shows the dashboard.
export function LandingScreen({ onOpened }: { onOpened: () => void }) {
  const { t, i18n } = useTranslation()
  const reduce = useReducedMotion()
  const [opening, setOpening] = useState(false)
  const [zoom, setZoom] = useState(1)
  const timer = useRef<number | undefined>(undefined)

  // Half-speed version of the full animation: the box is open in under 1 second
  // (shopkeepers open it many times a day).
  const speed = 0.5

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function open(event: MouseEvent<HTMLButtonElement>) {
    if (opening) return
    // Zoom at most 2x, and never wider than the screen: Chrome stops drawing
    // parts of a 3D box that is zoomed past the screen edges on narrow phones.
    const boxWidth = event.currentTarget.getBoundingClientRect().width
    setZoom(Math.max(1, Math.min(2, window.innerWidth / boxWidth)))
    if (reduce) {
      onOpened() // reduced motion: no 3D, just the screen fade
      return
    }
    setOpening(true)
    // Hand over to the inside screens while the zoom is finishing:
    // 1450 × 0.5 = 725 ms, plus the 0.2 s fade in App = under 1 s in total.
    timer.current = window.setTimeout(onOpened, 1450 * speed)
  }

  return (
    // Title + tagline + box + hint form one group, centred vertically.
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-6 py-16">
      <ScreenFrame />
      <SyncDot className="absolute top-6 right-6 z-30" />

      {/* Title fades up and away as the box opens */}
      <motion.header
        className="relative z-10 mb-[54px] text-center sm:mb-[78px]"
        animate={opening ? { opacity: 0, y: -24 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.4 * speed, ease: WEIGHTY_EASE }}
      >
        <PosterTitle text={t('app.name')} className="text-[4rem] sm:text-8xl" />
        <p className="mt-3 flex items-center justify-center gap-3 font-poster text-xl text-parchment/85 sm:text-2xl">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-brass sm:w-14" />
          {t('landing.tagline')}
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-brass sm:w-14" />
        </p>
      </motion.header>

      <div className="relative z-10">
        {/* Soft shadow under the box: shrinks and fades as the box floats up */}
        <div
          aria-hidden="true"
          className={`gp-idle-shadow absolute -bottom-9 left-1/2 h-10 w-[110%] rounded-[50%] blur-xl ${opening ? 'gp-idle--paused' : ''}`}
          style={{ background: 'radial-gradient(ellipse, rgb(10 1 5 / 0.9), transparent 70%)' }}
        />
        {/* Idle float is paused (not removed) when opening, so the box never jumps */}
        <button
          type="button"
          onClick={open}
          aria-label={t('landing.tagline')}
          className={`gp-idle relative block cursor-pointer rounded-lg ${opening ? 'gp-idle--paused' : ''}`}
        >
          <GallaPettiBox opening={opening} speed={speed} zoom={zoom} />
        </button>
      </div>

      <motion.p
        // Wide letter spacing only for English: it breaks Kannada/Hindi letters apart.
        className={`relative z-10 mt-12 text-xs text-brass-light/65 sm:mt-14 sm:text-sm ${i18n.language === 'en' ? 'tracking-[0.28em] uppercase' : ''}`}
        animate={{ opacity: opening ? 0 : 1 }}
        transition={{ duration: 0.25 }}
      >
        {t('landing.tap')}
      </motion.p>

      {/* Warm light from the open box floods the screen, then the dashboard fades in */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20"
        style={{
          background:
            'radial-gradient(ellipse at 50% 50%, rgb(242 183 5 / 0.55) 0%, rgb(138 51 36 / 0.95) 45%, #2E140D 100%)',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: opening ? 1 : 0 }}
        transition={{ duration: 0.5 * speed, delay: opening ? 0.95 * speed : 0, ease: 'easeIn' }}
      />

      {/* Skip: straight to the dashboard */}
      <button
        type="button"
        onClick={onOpened}
        className="absolute right-8 bottom-[max(2rem,env(safe-area-inset-bottom))] z-30 rounded-full border border-brass/50 px-4 py-2 text-sm font-semibold text-brass-light/90 transition-colors hover:border-brass-light hover:text-brass-light"
      >
        {t('landing.skip')}
      </button>
    </main>
  )
}
