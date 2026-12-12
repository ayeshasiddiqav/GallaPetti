import { useTranslation } from 'react-i18next'
import { ScreenFrame } from '../components/ScreenFrame'
import { LANGUAGES, type Language } from '../i18n'

// First open only: three big buttons, in the same dark aubergine / rosewood look as the landing box.
// The question is shown in all three languages, because we don't know yet which one the shopkeeper reads.
// (The sunburst background is drawn by App behind this screen.)
export function LanguagePickerScreen({ onPick }: { onPick: (l: Language) => void }) {
  const { t } = useTranslation()
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center gap-9 overflow-hidden px-6 py-12 text-parchment">
      <ScreenFrame />
      <div className="relative z-10 space-y-1.5 text-center">
        {LANGUAGES.map((l) => (
          <p key={l} lang={l} className="font-poster text-2xl text-parchment/85 first:text-4xl first:text-haldi">
            {t('lang.title', { lng: l })}
          </p>
        ))}
      </div>
      <div className="relative z-10 grid w-full max-w-sm gap-4">
        {LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            onClick={() => onPick(l)}
            // Rosewood wood panel with a brass edge, like the box.
            className="wood min-h-20 rounded-2xl border-[3px] border-brass text-3xl font-bold text-haldi shadow-[0_5px_0_#2e140d,0_10px_22px_rgb(10_1_5/0.55)] transition-transform hover:brightness-110 active:translate-y-1 active:shadow-[0_1px_0_#2e140d]"
          >
            {t(`lang.${l}`)}
          </button>
        ))}
      </div>
    </main>
  )
}
