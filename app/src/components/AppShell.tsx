import { ArrowLeft, Bot, Home, Package, Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TabName } from '../lib/routes'
import { useShopName } from '../lib/settings'
import { LanguageSelect } from './LanguageSelect'
import { SyncDot } from './SyncDot'

const TABS: { name: TabName; Icon: typeof Home }[] = [
  { name: 'home', Icon: Home },
  { name: 'stock', Icon: Package },
  { name: 'chotu', Icon: Bot },
  { name: 'settings', Icon: Settings },
]

// Frame for every inside screen: rosewood top bar (shop name, language, sync dot,
// settings), then the screen. Phone: tabs at the bottom. Laptop: the same tabs as a side bar.
export function AppShell({ active, onTab, children }: { active: TabName | null; onTab: (t: TabName) => void; children: ReactNode }) {
  const { t } = useTranslation()
  const shop = useShopName()

  return (
    <div className="plain min-h-svh md:flex">
      {/* Side bar (laptop) */}
      <nav aria-label={t('nav.main')} className="hidden w-56 shrink-0 flex-col gap-1 border-r-4 border-brass bg-rosewood-700 px-3 py-5 md:sticky md:top-0 md:flex md:h-svh">
        <div className="mb-5 px-3 font-poster text-2xl text-haldi">{t('app.name')}</div>
        {TABS.map(({ name, Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => onTab(name)}
            aria-current={active === name ? 'page' : undefined}
            className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-lg font-semibold ${active === name ? 'bg-parchment text-rosewood-700' : 'text-parchment/85 hover:bg-rosewood-500'}`}
          >
            <Icon size={22} aria-hidden="true" /> {t(`nav.${name}`)}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b-4 border-brass bg-rosewood-700 py-1.5 pr-1.5 pl-4 text-parchment">
          <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{shop || t('top.default_shop')}</h1>
          <LanguageSelect />
          <SyncDot />
          <button type="button" onClick={() => onTab('settings')} aria-label={t('nav.settings')} className="flex h-12 w-12 items-center justify-center rounded-full hover:bg-rosewood-500">
            <Settings size={24} aria-hidden="true" />
          </button>
        </header>
        <main className="mx-auto max-w-3xl px-4 pt-4 pb-28 md:px-8 md:pb-10">{children}</main>
      </div>

      {/* Bottom tabs (phone) */}
      <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t-4 border-brass bg-rosewood-700 pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map(({ name, Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => onTab(name)}
            aria-current={active === name ? 'page' : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm font-semibold ${active === name ? 'text-haldi' : 'text-parchment/80'}`}
          >
            <Icon size={24} aria-hidden="true" />
            {t(`nav.${name}`)}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** Back arrow + title for screens opened from a tab (customer, history, judge). */
export function BackHeader({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack: () => void; right?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="mb-4 flex items-center gap-2">
      <button type="button" onClick={onBack} aria-label={t('nav.back')} className="-ml-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-parchment-dark">
        <ArrowLeft size={26} aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-poster text-[1.7rem] leading-tight">{title}</h2>
        {subtitle && <p className="truncate text-ink/60">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}
