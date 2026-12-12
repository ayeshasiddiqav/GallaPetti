import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastContext } from '../lib/toastContext'
import { PaperSlipToast } from './PaperSlipToast'

// Holds the current message and hides it after a few seconds.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback((text: string) => {
    setMessage(text)
    window.clearTimeout(timer.current)
    // longer messages stay a bit longer
    timer.current = window.setTimeout(() => setMessage(null), Math.min(6000, 2200 + text.length * 35))
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <PaperSlipToast message={message} />
    </ToastContext.Provider>
  )
}
