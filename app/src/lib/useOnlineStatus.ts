import { useEffect, useState } from 'react'

// Tracks the browser's online/offline signal.
// Step 5 will add a real ping to the server, because navigator.onLine can say
// "online" when the Wi-Fi has no internet.
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return online
}
