// Small per-phone settings kept in the local DB's meta table: language and shop name.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import i18n, { isLanguage, type Language } from '../i18n'

export async function getSavedLanguage(): Promise<Language | null> {
  const v = (await db.meta.get('language'))?.value
  return isLanguage(v) ? v : null
}

export async function setLanguage(lng: Language) {
  await db.meta.put({ key: 'language', value: lng })
  await i18n.changeLanguage(lng)
  document.documentElement.lang = lng
}

export async function setShopName(name: string) {
  await db.meta.put({ key: 'shop_name', value: name.trim() })
}

/** Shop name as typed in Settings ('' = not set yet). */
export function useShopName(): string {
  return useLiveQuery(async () => String((await db.meta.get('shop_name'))?.value ?? ''), [], '')
}
