import { useLiveQuery } from 'dexie-react-hooks'
import { CloudCheck, CloudOff, CloudUpload, RefreshCw, TriangleAlert } from 'lucide-react'
import { db } from '../db/db'
import { syncNow } from '../sync/syncEngine'
import { isOffline, useSyncState } from '../sync/syncStore'

// Sync status pill: Offline / Pending n / Syncing / Synced. Tap it to sync now.
// "Offline" also covers "Wi-Fi on but server unreachable" (real ping, not just navigator.onLine).
export function SyncPill({ className = '' }: { className?: string }) {
  const s = useSyncState()
  const pending = useLiveQuery(() => db.sync_queue.count(), [], 0)

  const look = isOffline(s)
    ? { label: pending > 0 ? `Offline · ${pending}` : 'Offline', Icon: CloudOff, cls: 'brass text-ink', dot: 'bg-ink/70', spin: false }
    : s.syncing
      ? { label: 'Syncing', Icon: RefreshCw, cls: 'bg-marigold text-ink', dot: 'bg-ink/70', spin: true }
      : s.lastError
        ? { label: pending > 0 ? `Retry · ${pending}` : 'Sync error', Icon: TriangleAlert, cls: 'bg-kumkum text-parchment', dot: 'bg-parchment', spin: false }
        : pending > 0
          ? { label: `Pending ${pending}`, Icon: CloudUpload, cls: 'bg-marigold text-ink', dot: 'bg-ink/70', spin: false }
          : { label: 'Synced', Icon: CloudCheck, cls: 'bg-peacock text-parchment', dot: 'bg-jade', spin: false }

  const title = isOffline(s)
    ? `${s.forcedOffline ? 'Simulated offline. ' : ''}${pending} change(s) saved on this phone, will sync when online`
    : s.lastError
      ? `${s.lastError}. Tap to retry.`
      : 'Tap to sync now'

  return (
    <button
      type="button"
      onClick={() => void syncNow('manual')}
      aria-live="polite"
      title={title}
      aria-label={`Sync status: ${look.label}. ${title}`}
      className={`flex shrink-0 items-center gap-2 rounded-full border border-brass-light/60 px-3.5 py-1.5 text-sm font-semibold shadow-[0_4px_14px_rgb(18_3_10/0.6)] transition-transform active:translate-y-[2px] ${look.cls} ${className}`}
    >
      <span className={`h-2 w-2 rounded-full ${look.dot}`} />
      <look.Icon size={16} strokeWidth={2.2} aria-hidden="true" className={look.spin ? 'animate-spin' : ''} />
      <span>{look.label}</span>
    </button>
  )
}
