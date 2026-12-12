import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

// Shown once per app open (a page reload counts as a new open), not every time a screen changes.
let introShown = false

/** Chotu's friendly face: haldi face, eyes and a smile. Drawn in SVG, no image file. */
function ChotuFace() {
  return (
    <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="#F2B705" stroke="#1B1A2E" strokeWidth="2" />
      <circle cx="16.5" cy="23" r="2.7" fill="#1B1A2E" />
      <circle cx="31.5" cy="23" r="2.7" fill="#1B1A2E" />
      <circle cx="17.3" cy="22.1" r="0.9" fill="#FFFAF1" />
      <circle cx="32.3" cy="22.1" r="0.9" fill="#FFFAF1" />
      <path d="M15.5 30.5c2.4 4.4 14.6 4.4 17 0" fill="none" stroke="#1B1A2E" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="11.5" cy="29" r="2.6" fill="#F28C28" opacity="0.55" />
      <circle cx="36.5" cy="29" r="2.6" fill="#F28C28" opacity="0.55" />
    </svg>
  )
}

/**
 * The round Chotu button, fixed at the bottom-right of every screen (above the bottom tabs on a phone).
 * Right after the box opens, a speech bubble pops out of it once. Tapping anywhere closes the
 * bubble back into the button (the tap still does what it was for). Tapping the button opens Chotu.
 */
export function ChotuFab({ onOpen, hidden }: { onOpen: () => void; hidden: boolean }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const [bubble, setBubble] = useState(false)

  // Pop the intro bubble shortly after the box has opened (this component mounts when it opens).
  useEffect(() => {
    if (introShown) return
    const id = window.setTimeout(() => {
      introShown = true
      setBubble(true)
    }, 600)
    return () => window.clearTimeout(id)
  }, [])

  // Bubble open: the next tap anywhere closes it. Capture phase, and we do NOT stop the tap,
  // so whatever was tapped still works.
  useEffect(() => {
    if (!bubble) return
    const close = () => setBubble(false)
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', close, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', close, true)
    }
  }, [bubble])

  // On the Chotu screen itself the button would do nothing, so it is hidden there.
  if (hidden) return null

  return (
    <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[35] md:right-6 md:bottom-6">
      <AnimatePresence>
        {bubble && (
          <motion.div
            role="status"
            // Grows out of the button's corner and shrinks back into it.
            style={{ transformOrigin: '90% 100%' }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.2 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.2 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="absolute right-0 bottom-[calc(100%+0.9rem)] w-[min(19rem,calc(100vw-2rem))] rounded-2xl border-2 border-brass bg-cream p-4 text-lg leading-snug text-ink shadow-[0_8px_24px_rgb(36_8_22/0.35)]"
          >
            {t('chotu.bubble')}
            {/* little tail pointing at the button */}
            <span aria-hidden="true" className="absolute -bottom-[9px] right-6 h-4 w-4 rotate-45 border-r-2 border-b-2 border-brass bg-cream" />
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={onOpen}
        aria-label={t('chotu.open')}
        title={t('chotu.open')}
        className="brass relative flex h-16 w-16 items-center justify-center rounded-full p-1 transition-transform active:scale-95"
      >
        {/* soft pulse ring */}
        <span aria-hidden="true" className="chotu-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-brass-light" />
        <span className="block h-full w-full overflow-hidden rounded-full border-2 border-rosewood-900 bg-rosewood-700 p-[3px]">
          <ChotuFace />
        </span>
      </button>
    </div>
  )
}
