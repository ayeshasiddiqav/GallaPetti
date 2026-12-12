import { Loader2, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MicButton } from '../components/MicButton'
import { NewCustomerSheet } from '../components/NewCustomerSheet'
import { Button, Card, DueAmount } from '../components/plain'
import { useLedger } from '../db/useLedger'
import { dailySummary, dayKey, getAllBalances } from '../lib/ledger'
import { formatMoney } from '../lib/formatMoney'
import type { Nav } from '../lib/routes'
import { displayName } from '../lib/names'
import { matchesCustomer } from '../lib/search'
import { useToast } from '../lib/toastContext'
import { useDisplayName } from '../lib/useDisplayName'
import { ChotuError, askChotu, chotuErrorKey } from '../lib/chotuApi'
import { canRecord, type Audio } from '../lib/voice'
import { isOffline, useSyncState } from '../sync/syncStore'

// Home: find a customer fast. Big search, "New customer", today's totals,
// then everyone with their due (highest first).
export function HomeScreen({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const data = useLedger()
  const dn = useDisplayName()
  const offline = isOffline(useSyncState())
  const [q, setQ] = useState('')
  const [hearing, setHearing] = useState(false) // waiting for Chotu to turn speech into a name
  const [adding, setAdding] = useState(false)
  const [todayKey] = useState(() => dayKey(new Date())) // read the clock once, not on every render

  const view = useMemo(() => {
    if (!data) return null
    const balances = getAllBalances(data.entries)
    const list = data.customers
      .filter((c) => matchesCustomer(c, q))
      .map((c) => ({ c, balance: balances.get(c.id) ?? 0 }))
      .sort((a, b) => b.balance - a.balance || a.c.name.localeCompare(b.c.name))
    return { list, today: dailySummary(data.entries, todayKey) }
  }, [data, q, todayKey])

  // Mic in the search bar: speak a name, Chotu writes it into the search box.
  async function searchByVoice(audio: Audio) {
    if (!data) return
    setHearing(true)
    try {
      const customers = data.customers.map((c) => ({ id: c.id, name: displayName(c, i18n.language), due: 0 })) // names only are needed here
      const res = await askChotu({ purpose: 'search', audio, language: i18n.language, customers })
      if (res.transcript) setQ(res.transcript)
      else toast(t('chotu.err_empty'))
    } catch (e) {
      toast(t(chotuErrorKey(e instanceof ChotuError ? e.code : 'chotu_failed')))
    } finally {
      setHearing(false)
    }
  }

  return (
    <>
      <div className="relative">
        <label className="relative block">
          <span className="sr-only">{t('home.search')}</span>
          <Search size={26} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink/45" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('home.search')}
            autoFocus
            autoComplete="off"
            className="h-16 w-full rounded-2xl border-2 border-brass bg-cream pr-16 pl-14 text-xl text-ink shadow-[0_2px_8px_rgb(90_35_24/0.12)] placeholder:text-ink/45 focus:border-rosewood-700 focus:outline-none"
          />
        </label>
        {/* Voice search needs the internet, so the mic is hidden when offline. */}
        {canRecord() && !offline && (
          <div className="absolute top-1/2 right-2 -translate-y-1/2">
            {hearing ? (
              <span className="flex h-12 w-12 items-center justify-center text-rosewood-700" role="status" aria-label={t('chotu.thinking')}>
                <Loader2 size={26} className="animate-spin" aria-hidden="true" />
              </span>
            ) : (
              <MicButton label={t('chotu.voice_search')} maxMs={6000} onAudio={(a) => void searchByVoice(a)} onError={(code) => toast(t(chotuErrorKey(code)))} />
            )}
          </div>
        )}
      </div>

      <Button className="mt-3 w-full text-lg" onClick={() => setAdding(true)}>
        <Plus size={24} aria-hidden="true" /> {t('home.new_customer')}
      </Button>

      {view && (
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-parchment-dark/50 px-4 py-2.5">
          <span className="font-bold">{t('home.today')}:</span>
          <span className="money text-kumkum">{t('home.given_today', { amount: formatMoney(view.today.creditGiven) })}</span>
          <span className="money text-peacock">{t('home.received_today', { amount: formatMoney(view.today.collected) })}</span>
        </p>
      )}

      {view && (
        <section className="mt-5">
          <h3 className="mb-2 font-bold text-ink/70">{t('home.customers', { count: view.list.length })}</h3>
          {view.list.length === 0 ? (
            q ? (
              <Card className="p-5 text-center">
                <p className="mb-3 text-ink/70">{t('home.no_results', { q })}</p>
                <Button tone="outline" className="mx-auto" onClick={() => setAdding(true)}>
                  <Plus size={20} aria-hidden="true" /> {t('home.add_this', { q })}
                </Button>
              </Card>
            ) : (
              <Card className="p-6 text-center text-lg text-ink/70">{t('home.empty')}</Card>
            )
          ) : (
            <Card>
              <ul className="divide-y divide-parchment-dark">
                {view.list.map(({ c, balance }) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => nav.go({ name: 'customer', id: c.id })} className="flex min-h-[4.5rem] w-full items-center gap-3 px-4 py-2 text-left hover:bg-parchment/60">
                      <span className="min-w-0 flex-1 truncate text-xl font-semibold">{dn(c)}</span>
                      <DueAmount balance={balance} />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      )}

      <NewCustomerSheet
        open={adding}
        initial={q.trim()}
        onClose={() => setAdding(false)}
        onSaved={(c) => {
          setAdding(false)
          setQ(c.name) // the new customer is shown straight away
          toast(t('cust.added', { name: dn(c) }))
        }}
      />
    </>
  )
}
