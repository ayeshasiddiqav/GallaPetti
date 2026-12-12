import { AnimatePresence, motion } from 'framer-motion'
import { WEIGHTY_EASE } from '../lib/motion'

// A toast that slides up like a paper slip being pushed out of the galla.
export function PaperSlipToast({ message }: { message: string | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(5.75rem,env(safe-area-inset-bottom))] z-[60] md:bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex justify-center px-4">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            role="status"
            initial={{ y: 60, opacity: 0, rotate: -2 }}
            animate={{ y: 0, opacity: 1, rotate: -0.6 }}
            exit={{ y: 40, opacity: 0, rotate: 1 }}
            transition={{ duration: 0.45, ease: WEIGHTY_EASE }}
            className="max-w-sm rounded-[6px] border-y-2 border-dashed border-brass bg-ink px-5 py-3 text-center text-[17px] font-semibold text-parchment shadow-[0_8px_24px_rgb(18_3_10/0.6)]"
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
