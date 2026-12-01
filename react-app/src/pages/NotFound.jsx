
import { useTranslation } from 'react-i18next'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-8 text-center">
      <h1>404</h1>
      <p className="text-muted-foreground">{t('notFound.thisPageDoesntExist')}</p>
    </div>
  )
}

