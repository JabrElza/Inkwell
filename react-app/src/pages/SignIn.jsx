import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { signIn } from '../lib/api.js'
import { useTranslation } from 'react-i18next'

export default function SignIn() {
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const errors = {}
    if (!email) errors.email = t('signIn.emailRequired')
    if (!password) errors.password = t('signIn.passwordRequired')
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const result = await signIn(email, password)
      if (!result.success) {
        setFormError(result.error || t('signIn.incorrectCredentials'))
        return
      }
      await refresh()
      navigate('/home', { replace: true })
    } catch {
      setFormError(t('signIn.failure'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-full flex-1 bg-background">
      {/* Left panel — decorative, matches Figma design */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-border bg-surface-purple p-8 md:flex xl:p-12">
        <Link to="/" className="relative z-10 w-fit font-serif text-2xl font-bold tracking-tight text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
          inkwell
        </Link>
        <div className="relative z-10 space-y-6">
          <blockquote className="font-serif text-2xl font-semibold leading-tight text-foreground lg:text-3xl xl:text-4xl">
            &ldquo;{t('signIn.quote')}&rdquo;
          </blockquote>
          <p className="text-base text-muted-foreground max-w-[32ch]">
            {t('signIn.intro')}
          </p>
        </div>
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-40 bg-primary" />
        <div className="absolute top-24 -right-12 w-48 h-48 rounded-full opacity-25 bg-surface-yellow" />
      </div>

      {/* Right panel — form */}
      <div className="relative flex flex-1 items-center justify-center px-6 py-12 sm:px-8">
        <Link to="/" className="absolute left-6 top-6 font-serif text-2xl font-bold text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground md:hidden">
          inkwell
        </Link>
        <div className="w-full max-w-md space-y-7">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold">{t('signIn.title')}</h1>
            <p className="text-muted-foreground">{t('signIn.subtitle')}</p>
          </div>

          <form className="space-y-5" noValidate onSubmit={handleSubmit}>
            {formError && (
              <p className="rounded-lg px-3.5 py-2.5 text-sm bg-danger-bg text-danger" role="alert">
                {formError}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="signin-email" className="text-sm font-medium text-foreground">
                {t('signIn.email')}
              </label>
              <input
                id="signin-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                className="w-full rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30 aria-invalid:border-danger"
              />
              {fieldErrors.email && <p className="text-xs text-danger">{fieldErrors.email}</p>}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="signin-password" className="text-sm font-medium text-foreground">
                  {t('signIn.password')}
                </label>
                <Link to="/forgot-password" className="text-xs text-muted-foreground hover:underline">
                  {t('signIn.forgotPassword')}
                </Link>
              </div>
              <input
                id="signin-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                className="w-full rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30 aria-invalid:border-danger"
              />
              {fieldErrors.password && <p className="text-xs text-danger">{fieldErrors.password}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? t('signIn.signingIn') : t('landing.signIn')}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            {t('signIn.noAccount')}{' '}
            <Link to="/sign-up" className="font-semibold text-foreground hover:underline">
              {t('signIn.join')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}


