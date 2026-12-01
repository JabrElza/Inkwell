import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

// Shared two-panel layout used by the password recovery pages.
export default function AuthShell({ accent = 'bg-surface-purple', quote, blurb, leaving = false, children }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-1 min-h-full bg-background">
      <div className={`hidden lg:flex flex-col justify-between w-1/2 p-12 relative overflow-hidden ${accent}`}>
        <span className="relative z-10 font-serif text-2xl font-bold tracking-tight text-foreground">inkwell</span>
        <div className="relative z-10 space-y-6">
          <blockquote className="font-serif text-4xl font-semibold leading-tight text-foreground">{t('signIn.text')}{quote}{t('signIn.text2')}</blockquote>
          <p className="text-base text-muted-foreground max-w-[36ch]">{blurb}</p>
        </div>
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-40 bg-primary pointer-events-none" />
        <div className="absolute top-24 -right-12 w-48 h-48 rounded-full opacity-25 bg-surface-yellow pointer-events-none" />
      </div>

      <div className="flex-1 relative flex items-center justify-center p-8">
        <span className="lg:hidden absolute top-6 left-6 font-serif text-2xl font-bold text-foreground">inkwell</span>
        <div className={`aha-stagger w-full max-w-md space-y-8 transition-opacity duration-200 ease-in ${leaving ? 'opacity-0' : 'opacity-100'}`}>
          {children}
        </div>
      </div>
    </div>
  )
}

export function FieldError({ id, error }) {
  if (!error) return null
  return (
    <p id={id} key={error.message} role={error.level === 'warning' ? 'status' : 'alert'} className={`aha-error text-xs ${error.level === 'warning' ? 'text-warning' : 'text-danger'}`}>
      {error.message}
    </p>
  )
}

export function Spinner() {
  return (
    <svg aria-hidden="true" className="aha-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  )
}

export function BackToSignIn() {
  const { t } = useTranslation()
  return (
    <p className="text-center text-sm text-muted-foreground">{t('authShell.rememberYourPassword')}{' '}
      <Link to="/sign-in" className="font-semibold text-foreground hover:underline">{t('signUp.signIn')}</Link>
    </p>
  )
}