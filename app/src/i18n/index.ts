// Translations: English, Kannada, Hindi. Every visible string goes through t('key').
// The chosen language is saved in the local DB (meta 'language'), see lib/settings.ts.
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import hi from './hi.json'
import kn from './kn.json'

export const LANGUAGES = ['en', 'kn', 'hi'] as const
export type Language = (typeof LANGUAGES)[number]
export const isLanguage = (v: unknown): v is Language => typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v)

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, kn: { translation: kn }, hi: { translation: hi } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes text
})

/** Locale for dates and numbers, e.g. "kn-IN". */
export const localeOf = (lng: string) => `${isLanguage(lng) ? lng : 'en'}-IN`

export default i18n
