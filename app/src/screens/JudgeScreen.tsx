import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, CloudOff, Copy, GitMerge, RefreshCw, Server } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BackHeader } from '../components/AppShell'
import { Button, Card } from '../components/plain'
import { db } from '../db/db'
import { localeOf } from '../i18n'
import { errorText } from '../lib/errorText'
import type { Nav } from '../lib/routes'
import type { ServerStats } from '../sync/api'
import { getServerStats, replayLastPacket, setForcedOffline, simulateSecondPhoneEdit, syncNow, type SimulatedConflict } from '../sync/syncEngine'
import { isOffline, useSyncState } from '../sync/syncStore'

// Judge Mode (Settings > Testing): buttons that prove offline, idempotency and
// conflict handling live. The sync log lines are technical logs and stay in English.

export function JudgeScreen({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation()
  const s = useSyncState()
  const offline = isOffline(s)
  const local = useLiveQuery(async () => ({ entries: await db.entries.count(), pending: await db.sync_queue.count() }), [])
  const [stats, setStats] = useState<ServerStats | null>(null)
  const [statsFailed, setStatsFailed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [replay, setReplay] = useState<{ ok: boolean; text: string } | null>(null)
  const [sim, setSim] = useState<SimulatedConflict | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refreshStats = useCallback(async () => {
    if (isOffline()) return
    try {
      setStats(await getServerStats())
      setStatsFailed(false)
    } catch {
      setStatsFailed(true)
    }
  }, [])

  // Keep the server count fresh while this screen is open.
  useEffect(() => {
    const first = setTimeout(() => void refreshStats(), 0)
    const timer = setInterval(() => void refreshStats(), 4000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [refreshStats, s.lastSyncAt])

  async function run(name: string, job: () => Promise<void>) {
    setBusy(name)
    setError(null)
    try {
      await job()
      await refreshStats()
    } catch (e) {
      setError(errorText(t, e))
    } finally {
      setBusy(null)
    }
  }

  const fmt = new Intl.DateTimeFormat(localeOf(i18n.language), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  const lastSync = s.lastSyncAt ? fmt.format(new Date(s.lastSyncAt)) : t('settings.never')
  const who = (d: string) => (sim && d === sim.thisPhone ? t('judge.this_phone') : d)

  return (
    <>
      <BackHeader title={t('judge.title')} subtitle={t('judge.subtitle')} onBack={nav.back} />
      {error && <p className="mb-4 rounded-xl bg-kumkum px-4 py-3 font-semibold text-parchment">{error}</p>}

      <div className="grid gap-4">
        {/* 1. Network + sync */}
        <Section icon={<CloudOff size={20} aria-hidden="true" />} title={t('judge.network')}>
          <p className="mb-3 text-ink/70">
            {s.forcedOffline ? t('judge.state_sim') : offline ? t('judge.state_off') : t('judge.state_on')} {t('judge.waiting', { n: local?.pending ?? 0, time: lastSync })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button tone="brass" onClick={() => setForcedOffline(!s.forcedOffline)} aria-pressed={s.forcedOffline}>
              {s.forcedOffline ? t('judge.go_online') : t('judge.sim_offline')}
            </Button>
            <Button tone="peacock" disabled={offline || s.syncing} onClick={() => void run('sync', () => syncNow('manual'))}>
              <RefreshCw size={18} className={s.syncing ? 'animate-spin' : ''} aria-hidden="true" /> {t('settings.sync_now')}
            </Button>
          </div>
          {s.lastError && <p className="mt-2 font-semibold text-kumkum">{t('judge.last_error', { msg: s.lastError })}</p>}
        </Section>

        {/* 2. Server record count */}
        <Section icon={<Server size={20} aria-hidden="true" />} title={t('judge.server')}>
          {stats && !offline ? (
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Stat label={t('judge.server_entries')} value={stats.entries} />
              <Stat label={t('judge.phone_entries')} value={local?.entries ?? 0} />
              <Stat label={t('judge.conflicts')} value={stats.conflicts} />
              <Stat label={t('judge.customers')} value={stats.customers} />
              <Stat label={t('judge.items')} value={stats.products} />
              <Stat label={t('judge.seq')} value={stats.latest_seq} />
            </dl>
          ) : (
            <p className="text-ink/70">{offline || statsFailed ? t('judge.no_server') : t('judge.loading')}</p>
          )}
        </Section>

        {/* 3. Duplicate packet */}
        <Section icon={<Copy size={20} aria-hidden="true" />} title={t('judge.replay')}>
          <p className="mb-3 text-ink/70">{t('judge.replay_desc')}</p>
          <Button
            disabled={offline || busy !== null}
            onClick={() =>
              void run('replay', async () => {
                const before = (await getServerStats()).entries
                const r = await replayLastPacket()
                const after = (await getServerStats()).entries
                const ok = r.duplicates === r.total && before === after
                setReplay({ ok, text: ok ? t('judge.replay_ok', { n: r.total, entries: after }) : t('judge.replay_bad', { d: r.duplicates, n: r.total, before, after }) })
              })
            }
          >
            {busy === 'replay' ? t('judge.replaying') : t('judge.replay')}
          </Button>
          {replay && (
            <p className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 font-bold text-parchment ${replay.ok ? 'bg-peacock' : 'bg-kumkum'}`}>
              {replay.ok && <CheckCircle2 size={20} aria-hidden="true" />} {replay.text}
            </p>
          )}
        </Section>

        {/* 4. Conflict */}
        <Section icon={<GitMerge size={20} aria-hidden="true" />} title={t('judge.sim')}>
          <p className="mb-3 text-ink/70">{t('judge.sim_desc')}</p>
          <Button disabled={offline || busy !== null} onClick={() => void run('sim', async () => setSim(await simulateSecondPhoneEdit()))}>
            {busy === 'sim' ? t('judge.simulating') : t('judge.sim')}
          </Button>
          {sim && (
            <div className="mt-3">
              <p className="mb-2 font-semibold">
                {t('judge.answer', { name: sim.customerName })} <span className="text-kumkum">{sim.result?.status ?? '—'}</span>
              </p>
              <div className="overflow-x-auto">
                <table className="money w-full text-left text-[15px]">
                  <thead className="text-ink/60">
                    <tr>
                      <th className="py-1 pr-2">{t('judge.field')}</th>
                      <th className="py-1 pr-2">{t('judge.this_phone')}</th>
                      <th className="py-1 pr-2">{t('judge.phone_b')}</th>
                      <th className="py-1">{t('judge.result')}</th>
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
                            <span className="font-bold">{String(final)}</span> <span className="text-sm text-ink/60">{c ? t('judge.clash', { winner: who(c.winner) }) : t('judge.kept')}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-sm text-ink/60">{t('judge.logged')}</p>
            </div>
          )}
        </Section>

        {/* 5. Live sync log */}
        <Section title={t('judge.log')}>
          {s.log.length === 0 ? (
            <p className="text-ink/60">{t('judge.log_empty')}</p>
          ) : (
            <ol className="max-h-80 space-y-1 overflow-y-auto font-mono text-[13px]" lang="en">
              {s.log.map((l) => (
                <li key={l.id} className="flex gap-2">
                  <span className="shrink-0 text-ink/50">{new Date(l.at).toLocaleTimeString('en-IN')}</span>
                  <span className={l.tone === 'error' ? 'text-kumkum' : l.tone === 'warn' ? 'text-copper' : l.tone === 'ok' ? 'text-peacock' : 'text-ink'}>{l.text}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
    </>
  )
}

function Section({ icon, title, children }: { icon?: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <h3 className="mb-2 flex items-center gap-2 text-xl font-bold">
        {icon} {title}
      </h3>
      {children}
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-parchment-dark/50 px-1 py-2">
      <dd className="money text-2xl font-bold">{value}</dd>
      <dt className="text-xs leading-tight text-ink/60">{label}</dt>
    </div>
  )
}
