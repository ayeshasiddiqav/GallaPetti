import { useTranslation } from 'react-i18next'
import { type Named, displayName } from './names'

/** `const dn = useDisplayName(); dn(customer)` -> the name in the selected language's script. */
export function useDisplayName() {
  const { i18n } = useTranslation()
  return (c: Named) => displayName(c, i18n.language)
}
