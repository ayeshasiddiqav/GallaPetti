import { createContext, useContext } from 'react'

// Lets any screen show a paper-slip message: const toast = useToast(); toast('Saved')
export const ToastContext = createContext<(message: string) => void>(() => {})

export function useToast() {
  return useContext(ToastContext)
}
