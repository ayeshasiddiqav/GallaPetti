import type { TFunction } from 'i18next'
import { LedgerError } from '../db/actions'

/** Turn any error into a sentence in the chosen language. */
export function errorText(t: TFunction, e: unknown): string {
  if (e instanceof LedgerError) return t(e.message, e.params)
  if (e instanceof Error && /^(err|judge)\.[a-z_]+$/.test(e.message)) return t(e.message)
  return t('err.unknown')
}
