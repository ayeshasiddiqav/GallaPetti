import { useTranslation } from 'react-i18next'
import { LANGUAGES, isLanguage } from '../i18n'
import { setLanguage } from '../lib/settings'

// Language switch in the top bar: English / ಕನ್ನಡ / हिंदी. Saved on this phone.
export function LanguageSelect({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation()
  return (
    <select
      aria-label={t('top.language')}
      value={i18n.language}
      onChange={(e) => isLanguage(e.target.value) && void setLanguage(e.target.value)}
      className={`h-11 rounded-lg border border-brass/70 bg-rosewood-900 px-2 text-base font-semibold text-parchment ${className}`}
    >
      {LANGUAGES.map((l) => (
        <option key={l} value={l}>
          {t(`lang.${l}`)}
        </option>
      ))}
    </select>
  )
}
