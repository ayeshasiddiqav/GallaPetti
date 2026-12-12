import { motion } from 'framer-motion'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { GallaPettiBox } from '../components/GallaPettiBox'
import { PosterTitle } from '../components/PosterTitle'
import { ScreenFrame } from '../components/ScreenFrame'
import { useTranslation } from 'react-i18next'
import { SyncDot } from '../components/SyncDot'
import { WEIGHTY_EASE } from '../lib/motion'

// Read straight from the browser setting at the moment we need it.
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Landing: the closed galla petti. It opens BY ITSELF a moment after it appears (latch flips,
// lid opens, camera zooms into the box), then the parent shows Home. No tap is needed, but
// tapping the box or "Skip" is still allowed. With "reduce motion" on, there is no 3D: just a fade.
export function LandingScreen({ onOpened }: { onOpened: () => void }) {
  const { t } = useTranslation()
  const [opening, setOpening] = useState(false)
  const [zoom, setZoom] = useState(1)
  const timer = useRef<number | undefined>(undefined)
  const boxButton = useRef<HTMLButtonElement>(null)
  const started = useRef(false)

  // Timings in GallaPettiBox are in seconds at speed 1: latch 0–0.6 s, lid 0.5–1.5 s,
  // zoom 1.0–2.3 s. Then App's 0.2 s fade into Home = about 2.5 s in total.
  const speed = 1

  // Open by itself: the closed box is visible for a moment (0.35 s), then the ~0.7 s opening plays.
  // useEffectEvent: the timer always calls the latest open() without re-running this effect.
  const autoOpen = useEffectEvent(() => open())
  useEffect(() => {
    const id = window.setTimeout(autoOpen, prefersReducedMotion() ? 150 : 350)
    return () => {
      window.clearTimeout(id)
      window.clearTimeout(timer.current)
      started.current = false // (React StrictMode runs effects twice in development)
    }
  }, [])

  function open() {
    if (started.current) return
    started.current = true
    // Zoom at most 2x, and never wider than the screen: Chrome stops drawing
    // parts of a 3D box that is zoomed past the screen edges on narrow phones.
    const boxWidth = boxButton.current?.getBoundingClientRect().width ?? 300
    setZoom(Math.max(1, Math.min(2, window.innerWidth / boxWidth)))
    if (prefersReducedMotion()) {
      onOpened() // reduced motion: no 3D, just the screen fade
      return
    }
    setOpening(true)
    // Hand over to Home when the zoom ends (2.3 s); App then fades in for 0.2 s = ~2.5 s.
    timer.current = window.setTimeout(onOpened, 2300 * speed)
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
        transition={{ duration: 0.6 * speed, ease: WEIGHTY_EASE }}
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
          ref={boxButton}
          onClick={open}
          aria-label={t('landing.tagline')}
          className={`gp-idle relative block cursor-pointer rounded-lg ${opening ? 'gp-idle--paused' : ''}`}
        >
          <GallaPettiBox opening={opening} speed={speed} zoom={zoom} />
        </button>
      </div>

      {/* (No "tap the latch" hint any more: the box opens by itself.) */}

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
        transition={{ duration: 0.7 * speed, delay: opening ? 1.6 * speed : 0, ease: WEIGHTY_EASE }}
      />

      {/* Skip: straight to Home */}
      <button
        type="button"
        onClick={() => {
          window.clearTimeout(timer.current)
          onOpened()
        }}
        className="absolute right-8 bottom-[max(2rem,env(safe-area-inset-bottom))] z-30 rounded-full border border-brass/50 px-4 py-2 text-sm font-semibold text-brass-light/90 transition-colors hover:border-brass-light hover:text-brass-light"
      >
        {t('landing.skip')}
      </button>
    </main>
  )
}
