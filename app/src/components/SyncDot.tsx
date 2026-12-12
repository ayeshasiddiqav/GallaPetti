import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { db } from '../db/db'
import { syncNow } from '../sync/syncEngine'
import { isOffline, useSyncState } from '../sync/syncStore'

// Small sync light: green = synced, orange = waiting/syncing, grey = offline,
// red = last try failed. Tap it to sync now.
export function SyncDot({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const s = useSyncState()
  const pending = useLiveQuery(() => db.sync_queue.count(), [], 0)

  const [colour, text] = isOffline(s)
    ? ['bg-ink/35', t('sync.offline')]
    : s.syncing
      ? ['bg-marigold animate-pulse', t('sync.syncing')]
      : s.lastError
        ? ['bg-kumkum', t('sync.error')]
        : pending > 0
          ? ['bg-marigold', t('sync.pending', { count: pending })]
          : ['bg-jade', t('sync.synced')]

  return (
    <button
      type="button"
      onClick={() => void syncNow('manual')}
      title={`${text}. ${t('sync.tap')}`}
      aria-label={`${text}. ${t('sync.tap')}`}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <span className={`h-4 w-4 rounded-full ring-2 ring-parchment/80 ${colour}`} />
    </button>
  )
}
