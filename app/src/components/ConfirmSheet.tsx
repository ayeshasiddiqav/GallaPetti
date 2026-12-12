import { useTranslation } from 'react-i18next'
import { Button } from './plain'
import { Sheet } from './Sheet'

// "Are you sure?" with one big Yes and one big No.
export function ConfirmSheet({ open, title, body, yes, no, danger = false, onYes, onNo }: {
  open: boolean
  title: string
  body: string
  yes?: string
  no?: string
  danger?: boolean
  onYes: () => void
  onNo: () => void
}) {
  const { t } = useTranslation()
  return (
    <Sheet open={open} title={title} onClose={onNo}>
      <p className="mb-5 text-lg">{body}</p>
      <div className="grid gap-3">
        <Button tone={danger ? 'kumkum' : 'peacock'} onClick={onYes}>
          {yes ?? t('common.yes')}
        </Button>
        <Button tone="outline" onClick={onNo}>
          {no ?? t('common.cancel')}
        </Button>
      </div>
    </Sheet>
  )
}
