import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, CloudOff, Copy, GitMerge, RefreshCw, Server } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ScreenShell } from '../components/ScreenShell'
import { BrassButton, Paper, PrimaryButton } from '../components/ui'
import { db } from '../db/db'
import type { Nav } from '../lib/routes'
import { formatDateTime } from '../lib/time'
import type { ServerStats } from '../sync/api'
import { getServerStats, replayLastPacket, setForcedOffline, simulateSecondPhoneEdit, syncNow, type SimulatedConflict } from '../sync/syncEngine'
import { isOffline, useSyncState } from '../sync/syncStore'

// Judge Mode: buttons that prove offline, idempotency and conflict handling live.

export function JudgeScreen({ nav }: { nav: Nav }) {
  const s = useSyncState()
  const offline = isOffline(s)
  const local = useLiveQuery(async () => ({ entries: await db.entries.count(), pending: await db.sync_queue.count() }), [])
  const [stats, setStats] = useState<ServerStats | null>(null)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [replay, setReplay] = useState<{ ok: boolean; text: string } | null>(null)
  const [sim, setSim] = useState<SimulatedConflict | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refreshStats = useCallback(async () => {
    if (isOffline()) return
    try {
      setStats(await getServerStats())
      setStatsError(null)
    } catch (e) {
      setStatsError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  // Keep the server count fresh while this screen is open.
  useEffect(() => {
    const first = setTimeout(() => void refreshStats(), 0)
    const t = setInterval(() => void refreshStats(), 4000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [refreshStats, s.lastSyncAt])

  async function run(name: string, job: () => Promise<void>) {
    setBusy(name)
    setError(null)
    try {
      await job()
      await refreshStats()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const iso = (v: string | null) => (v ? formatDateTime(v) : 'not yet')
  const isMine = (d: string) => sim && d === sim.thisPhone

  return (
    <ScreenShell title="Judge Mode" subtitle="Sync, duplicates and conflicts, live" onBack={nav.back}>
      {error && <p className="mb-4 rounded-[10px] bg-kumkum px-4 py-3 font-semibold text-parchment">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Network + sync */}
        <Paper className="p-4">
          <h2 className="mb-1 flex items-center gap-2 font-poster text-xl"><CloudOff size={18} aria-hidden="true" /> Network</h2>
          <p className="mb-3 text-sm text-ink/70">
            {s.forcedOffline ? 'Simulated offline: nothing leaves this phone.' : offline ? 'Offline or server not reachable.' : 'Online and server reachable.'}{' '}
            {local?.pending ?? 0} change(s) waiting. Last sync: {iso(s.lastSyncAt)}.
          </p>
          <div className="flex flex-wrap gap-2">
            <BrassButton onClick={() => setForcedOffline(!s.forcedOffline)} aria-pressed={s.forcedOffline}>
              {s.forcedOffline ? 'Go back online' : 'Simulate offline'}
            </BrassButton>
            <PrimaryButton disabled={offline || s.syncing} onClick={() => void run('sync', () => syncNow('manual'))}>
              <RefreshCw size={18} className={s.syncing ? 'animate-spin' : ''} aria-hidden="true" /> Sync now
            </PrimaryButton>
          </div>
          {s.lastError && <p className="mt-2 text-sm font-semibold text-kumkum">Last error: {s.lastError}</p>}
        </Paper>

        {/* 2. Server record count */}
        <Paper className="p-4">
          <h2 className="mb-1 flex items-center gap-2 font-poster text-xl"><Server size={18} aria-hidden="true" /> Server records</h2>
          {stats ? (
            <dl className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <Stat label="Entries on server" value={stats.entries} />
              <Stat label="Entries on phone" value={local?.entries ?? 0} />
              <Stat label="Conflicts logged" value={stats.conflicts} />
              <Stat label="Customers" value={stats.customers} />
              <Stat label="Items" value={stats.products} />
              <Stat label="Server seq" value={stats.latest_seq} />
            </dl>
          ) : (
            <p className="text-sm text-ink/70">{offline ? 'Offline: server count unavailable.' : (statsError ?? 'Loading…')}</p>
          )}
        </Paper>

        {/* 3. Duplicate packet */}
        <Paper className="p-4">
          <h2 className="mb-1 flex items-center gap-2 font-poster text-xl"><Copy size={18} aria-hidden="true" /> Replay last packet</h2>
          <p className="mb-3 text-sm text-ink/70">Sends the last batch again, byte for byte, like a flaky network would. Entry count must not change.</p>
          <PrimaryButton
            disabled={offline || busy !== null}
            onClick={() =>
              void run('replay', async () => {
                const before = (await getServerStats()).entries
                const r = await replayLastPacket()
                const after = (await getServerStats()).entries
                const ok = r.duplicates === r.total && before === after
                setReplay({ ok, text: ok ? `Duplicate ignored ✓  ${r.total} change(s) resent, server entries still ${after}` : `${r.duplicates}/${r.total} duplicate, entries ${before} → ${after}` })
              })
            }
          >
            {busy === 'replay' ? 'Replaying…' : 'Replay last packet'}
          </PrimaryButton>
          {replay && (
            <p className={`mt-3 flex items-center gap-2 rounded-[8px] px-3 py-2 font-bold ${replay.ok ? 'bg-peacock text-parchment' : 'bg-kumkum text-parchment'}`}>
              {replay.ok && <CheckCircle2 size={18} aria-hidden="true" />} {replay.text}
            </p>
          )}
        </Paper>

        {/* 4. Conflict */}
        <Paper className="p-4">
          <h2 className="mb-1 flex items-center gap-2 font-poster text-xl"><GitMerge size={18} aria-hidden="true" /> Simulate second phone edit</h2>
          <p className="mb-3 text-sm text-ink/70">
            This phone and phone-B edit the same customer offline. Different fields are both kept; the same field goes to the later edit.
          </p>
          <PrimaryButton disabled={offline || busy !== null} onClick={() => void run('sim', async () => setSim(await simulateSecondPhoneEdit()))}>
            {busy === 'sim' ? 'Simulating…' : 'Simulate second phone edit'}
          </PrimaryButton>
          {sim && (
            <div className="mt-3">
              <p className="mb-2 text-sm font-semibold">
                {sim.customerName}: server answered <span className="text-kumkum">{sim.result?.status ?? 'no answer'}</span>
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm tabular-nums">
                  <thead className="text-ink/60">
                    <tr>
                      <th className="py-1 pr-2">Field</th>
                      <th className="py-1 pr-2">This phone</th>
                      <th className="py-1 pr-2">phone-B</th>
                      <th className="py-1">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-parchment-dark">
                    {[...new Set([...Object.keys(sim.mine), ...Object.keys(sim.phoneB)])].map((f) => {
                      const c = sim.result?.conflicts?.find((x) => x.field === f)
                      const final = sim.finalRecord?.[f as keyof typeof sim.finalRecord]
                      return (
                        <tr key={f}>
                          <td className="py-1.5 pr-2 font-semibold">{f}</td>
                          <td className="py-1.5 pr-2">{f in sim.mine ? String(sim.mine[f]!.to) : '—'}</td>
                          <td className="py-1.5 pr-2">{f in sim.phoneB ? String(sim.phoneB[f]!.to) : '—'}</td>
                          <td className="py-1.5">
                            <span className="font-bold">{String(final)}</span>{' '}
                            <span className="text-xs text-ink/60">
                              {c ? `clash → ${isMine(c.winner) ? 'this phone' : c.winner} wins (later)` : 'kept, no clash'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-ink/60">Logged in History → Conflict with both values and the winner.</p>
            </div>
          )}
        </Paper>
      </div>

      {/* 5. Live sync log */}
      <Paper className="mt-4 p-4">
        <h2 className="mb-2 font-poster text-xl">Live sync log</h2>
        {s.log.length === 0 ? (
          <p className="text-sm text-ink/60">No sync activity yet in this session.</p>
        ) : (
          <ol className="max-h-80 space-y-1 overflow-y-auto font-mono text-[13px]">
            {s.log.map((l) => (
              <li key={l.id} className="flex gap-2">
                <span className="shrink-0 text-ink/50">{new Date(l.at).toLocaleTimeString('en-IN')}</span>
                <span className={l.tone === 'error' ? 'text-kumkum' : l.tone === 'warn' ? 'text-copper' : l.tone === 'ok' ? 'text-peacock' : 'text-ink'}>{l.text}</span>
              </li>
            ))}
          </ol>
        )}
      </Paper>
    </ScreenShell>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[8px] bg-parchment-dark/50 px-2 py-2">
      <dd className="text-2xl font-bold">{value}</dd>
      <dt className="text-xs text-ink/60">{label}</dt>
    </div>
  )
}
