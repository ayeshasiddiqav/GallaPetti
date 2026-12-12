import { useTranslation } from 'react-i18next'
import { LANGUAGES, type Language } from '../i18n'

// First open only: three big buttons. The question is shown in all three languages,
// because we don't know yet which one the shopkeeper reads.
export function LanguagePickerScreen({ onPick }: { onPick: (l: Language) => void }) {
  const { t } = useTranslation()
  return (
    <main className="plain flex min-h-svh flex-col items-center justify-center gap-8 px-6 py-10">
      <div className="space-y-1 text-center">
        {LANGUAGES.map((l) => (
          <p key={l} lang={l} className="font-poster text-2xl first:text-3xl">
            {t('lang.title', { lng: l })}
          </p>
        ))}
      </div>
      <div className="grid w-full max-w-sm gap-4">
        {LANGUAGES.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            onClick={() => onPick(l)}
            className="min-h-20 rounded-2xl border-4 border-brass bg-cream text-3xl font-bold text-rosewood-700 shadow-[0_4px_0_#7d5524] transition-transform active:translate-y-1 active:shadow-none"
          >
            {t(`lang.${l}`)}
          </button>
        ))}
      </div>
    </main>
  )
}
