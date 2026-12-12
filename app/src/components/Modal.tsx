import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { WEIGHTY_EASE } from '../lib/motion'

// A parchment sheet over a dim background. Slides up from the bottom on phones.
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(18_3_10/0.7)] sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="brass w-full max-w-lg rounded-t-[16px] p-[3px] sm:rounded-[16px]"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ duration: 0.35, ease: WEIGHTY_EASE }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wood max-h-[85svh] overflow-y-auto rounded-t-[13px] p-4 sm:rounded-[13px] sm:p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-poster text-2xl text-parchment">{title}</h2>
                <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full text-parchment-dark hover:bg-rosewood-900/60">
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
