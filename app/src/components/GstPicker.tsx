import { useTranslation } from 'react-i18next'
import { GST_RATES } from '../lib/gst'
import { Choice, Field } from './plain'

/** Pick a GST rate: 0, 5, 12 or 18 percent. */
export function GstPicker({ value, onChange }: { value: number; onChange: (rate: number) => void }) {
  const { t } = useTranslation()
  return (
    <Field label={t('item.gst')} hint={t('item.gst_hint')}>
      <Choice label={t('item.gst')} value={String(value)} onChange={(v) => onChange(Number(v))} options={GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }))} />
    </Field>
  )
}
