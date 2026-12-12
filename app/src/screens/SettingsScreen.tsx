import { ChevronRight, DatabaseZap, Gavel, History, RefreshCw, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { Button, Card, Choice, Field, Input } from '../components/plain'
import { loadDemoData, resetAllData } from '../db/testing'
import { LANGUAGES, localeOf, type Language } from '../i18n'
import type { Nav } from '../lib/routes'
import { setLanguage, setShopName, useShopName } from '../lib/settings'
import { useToast } from '../lib/toastContext'
import { syncNow } from '../sync/syncEngine'
import { isOffline, useSyncState } from '../sync/syncStore'

// Settings: shop name, language, sync, history. "Testing" holds the demo tools
// (load demo data, reset everything, Judge Mode) so daily users never see them by accident.
export function SettingsScreen({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const saved = useShopName()
  const [shop, setShop] = useState<string | null>(null) // null = not edited yet
  const sync = useSyncState()
  const [ask, setAsk] = useState<null | 'demo' | 'reset'>(null)
  const [busy, setBusy] = useState(false)

  const lastSync = sync.lastSyncAt
    ? new Intl.DateTimeFormat(localeOf(i18n.language), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(sync.lastSyncAt))
    : t('settings.never')

  async function run(job: () => Promise<string>) {
    setAsk(null)
    setBusy(true)
    try {
      toast(await job())
    } catch {
      toast(t('err.unknown'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <h2 className="font-poster text-[1.7rem]">{t('settings.title')}</h2>

      <Card className="grid gap-3 p-4">
        <Field label={t('settings.shop')}>
          <Input value={shop ?? saved} onChange={(e) => setShop(e.target.value)} placeholder={t('top.default_shop')} />
        </Field>
        <Button
          tone="outline"
          disabled={shop === null || shop.trim() === saved}
          onClick={async () => {
            await setShopName(shop ?? '')
            setShop(null)
            toast(t('cust.saved'))
          }}
        >
          {t('common.save')}
        </Button>
      </Card>

      <Card className="p-4">
        <p className="mb-2 font-semibold text-ink/80">{t('settings.language')}</p>
        <Choice<Language> label={t('settings.language')} value={i18n.language as Language} onChange={(l) => void setLanguage(l)} options={LANGUAGES.map((l) => ({ value: l, label: t(`lang.${l}`) }))} />
      </Card>

      <Card className="grid gap-3 p-4">
        <p className="font-semibold text-ink/80">{t('settings.sync')}</p>
        <p className="text-ink/70">{isOffline(sync) ? t('sync.offline') : t('settings.last_sync', { time: lastSync })}</p>
        <Button tone="peacock" disabled={isOffline(sync) || sync.syncing} onClick={() => void syncNow('manual')}>
          <RefreshCw size={20} className={sync.syncing ? 'animate-spin' : ''} aria-hidden="true" /> {t('settings.sync_now')}
        </Button>
      </Card>

      <Row icon={<History size={24} aria-hidden="true" />} title={t('settings.history')} desc={t('settings.history_desc')} onClick={() => nav.go({ name: 'history' })} />

      <section>
        <h3 className="text-lg font-bold">{t('settings.testing')}</h3>
        <p className="mb-2 text-ink/60">{t('settings.testing_desc')}</p>
        <div className="grid gap-3">
          <Row icon={<DatabaseZap size={24} aria-hidden="true" />} title={t('settings.load_demo')} disabled={busy} onClick={() => setAsk('demo')} />
          <Row icon={<Trash2 size={24} className="text-kumkum" aria-hidden="true" />} title={t('settings.reset')} disabled={busy} onClick={() => setAsk('reset')} />
          <Row icon={<Gavel size={24} aria-hidden="true" />} title={t('settings.judge')} desc={t('settings.judge_desc')} onClick={() => nav.go({ name: 'judge' })} />
        </div>
      </section>

      <ConfirmSheet
        open={ask === 'demo'}
        title={t('settings.load_demo')}
        body={t('settings.load_demo_confirm')}
        onNo={() => setAsk(null)}
        onYes={() =>
          void run(async () => {
            const n = await loadDemoData()
            void syncNow('demo data')
            return t('settings.demo_loaded', { n })
          })
        }
      />
      <ConfirmSheet
        open={ask === 'reset'}
        danger
        title={t('settings.reset')}
        body={t('settings.reset_confirm')}
        yes={t('settings.reset')}
        onNo={() => setAsk(null)}
        onYes={() => void run(async () => ((await resetAllData()) ? t('settings.reset_done') : t('settings.reset_local')))}
      />
    </div>
  )
}

function Row({ icon, title, desc, disabled, onClick }: { icon: ReactNode; title: string; desc?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex min-h-16 w-full items-center gap-4 rounded-2xl border border-parchment-dark bg-cream px-4 py-3 text-left shadow-[0_2px_8px_rgb(90_35_24/0.08)] disabled:opacity-50">
      <span className="text-rosewood-700">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold">{title}</span>
        {desc && <span className="block text-[15px] text-ink/60">{desc}</span>}
      </span>
      <ChevronRight size={22} className="text-ink/40" aria-hidden="true" />
    </button>
  )
}
