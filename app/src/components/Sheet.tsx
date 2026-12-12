import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

const openSheets: symbol[] = []

// Bottom sheet on phones (slides up from the bottom, easy to reach with a thumb);
// a centred box on laptops. Closes with the X, the Escape key or a tap outside.
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    // Escape closes only the top-most sheet (the last one opened).
    const me = Symbol('sheet')
    openSheets.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openSheets[openSheets.length - 1] === me) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openSheets.splice(openSheets.indexOf(me), 1)
    }
  }, [open])

  // Portal to <body>: a sheet opened from inside another sheet (e.g. "Save as advance?")
  // must not be trapped inside the first sheet's moving panel.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="plain fixed inset-0 z-50 flex items-end justify-center bg-rosewood-900/55 md:items-center md:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="flex max-h-[92svh] w-full flex-col rounded-t-3xl bg-parchment shadow-[0_-8px_30px_rgb(46_20_13/0.35)] md:max-w-lg md:rounded-3xl"
            initial={reduce ? { opacity: 0 } : { y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 80, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-parchment-dark px-5 py-3">
              <h2 className="min-w-0 flex-1 truncate font-poster text-2xl">{title}</h2>
              <button type="button" onClick={onClose} aria-label={t('common.close')} className="flex h-12 w-12 items-center justify-center rounded-full text-ink/70 hover:bg-parchment-dark">
                <X size={26} aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
