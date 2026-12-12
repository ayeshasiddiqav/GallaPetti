import { CloudCheck, CloudOff } from 'lucide-react'
import { useOnlineStatus } from '../lib/useOnlineStatus'

// Always-visible sync status.
// Step 1: only Online -> "Synced" and Offline -> "Offline" (browser signal).
// Step 5 will add "Pending n" from the real sync queue and a server ping.
export function SyncPill() {
  const online = useOnlineStatus()

  const look = online
    ? { label: 'Synced', Icon: CloudCheck, cls: 'bg-peacock text-parchment', dot: 'bg-jade' }
    : { label: 'Offline', Icon: CloudOff, cls: 'brass text-ink', dot: 'bg-ink/70' }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-50 flex items-center gap-2 rounded-full border border-brass-light/60 px-3.5 py-1.5 text-sm font-semibold shadow-[0_4px_14px_rgb(18_3_10/0.6)] sm:right-5 ${look.cls}`}
    >
      <span className={`h-2 w-2 rounded-full ${look.dot}`} />
      <look.Icon size={16} strokeWidth={2.2} aria-hidden="true" />
      <span>{look.label}</span>
    </div>
  )
}
