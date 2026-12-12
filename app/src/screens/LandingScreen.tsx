import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { GallaPettiBox } from '../components/GallaPettiBox'
import { WEIGHTY_EASE, hasOpenedBefore } from '../lib/motion'

// Landing: the closed galla petti. Tap it -> latch flips, lid opens,
// camera zooms into the box, then the parent shows the dashboard.
export function LandingScreen({ onOpened }: { onOpened: () => void }) {
  const reduce = useReducedMotion()
  const [opening, setOpening] = useState(false)
  const [zoom, setZoom] = useState(1)
  const timer = useRef<number | undefined>(undefined)

  // Full animation the first time; ~45% faster after that.
  const [speed] = useState(() => (hasOpenedBefore() ? 0.55 : 1))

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
    // Hand over to the dashboard while the zoom is finishing. The dashboard's
    // own 0.35s fade makes the total ≈ 1.8s (≈ 1s on the fast version).
    timer.current = window.setTimeout(onOpened, 1450 * speed)
  }

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Title fades up and away as the box opens */}
      <motion.header
        className="relative z-10 mb-10 text-center sm:mb-14"
        animate={opening ? { opacity: 0, y: -24 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.4 * speed, ease: WEIGHTY_EASE }}
      >
        <h1 className="poster-title text-6xl sm:text-8xl">Galla Petti</h1>
        <p className="mt-5 flex items-center justify-center gap-3 font-poster text-xl text-parchment/85 sm:text-2xl">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-brass sm:w-14" />
          Open your galla
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-brass sm:w-14" />
        </p>
      </motion.header>

      <div className="relative">
        {/* Warm floor shadow under the box */}
        <div
          aria-hidden="true"
          className="absolute -bottom-10 left-1/2 h-12 w-[115%] -translate-x-1/2 rounded-[50%] blur-xl"
          style={{ background: 'radial-gradient(ellipse, rgb(10 1 5 / 0.85), transparent 70%)' }}
        />
        <button
          type="button"
          onClick={open}
          aria-label="Open your galla"
          className={`relative block cursor-pointer rounded-lg ${opening ? '' : 'gp-float'}`}
        >
          <GallaPettiBox opening={opening} speed={speed} zoom={zoom} />
        </button>
      </div>

      <motion.p
        className="mt-14 text-sm tracking-[0.2em] text-brass-light/70 uppercase"
        animate={{ opacity: opening ? 0 : 1 }}
        transition={{ duration: 0.25 }}
      >
        Tap the latch to open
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
        className="absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] rounded-full border border-brass/50 px-4 py-2 text-sm font-semibold text-brass-light/90 transition-colors hover:border-brass-light hover:text-brass-light"
      >
        Skip
      </button>
    </main>
  )
}
