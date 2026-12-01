import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { requestPasswordReset } from '../lib/api.js'
import AuthShell, { BackToSignIn, FieldError, Spinner } from '../components/AuthShell.jsx'
import useSettledError from '../components/useSettledError.js'
import { sleep, withMinDelay } from '../lib/timing.js'
import { inputClass, submitClass } from '../components/authFormStyles.js'
import { useTranslation } from 'react-i18next'

function validateEmail(email, t) {
  const value = email.trim()
  if (!value) return { level: 'warning', message: t('forgotPassword.emailRequired') }
  if (value.length >= 255) return { level: 'danger', message: t('forgotPassword.emailTooLong') }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { level: 'danger', message: t('forgotPassword.emailInvalid') }
  return null
}

export default function ForgotPassword() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [formError, setFormError] = useState('')

  const emailRef = useRef(null)
  const confirmationRef = useRef(null)
  const wasSubmitted = useRef(false)

  const error = validateEmail(email, t)
  const shownError = useSettledError(error)

  // The swapped-out content takes keyboard focus with it, so move focus to the new view's start.
  useEffect(() => {
    if (submitted) confirmationRef.current?.focus()
    else if (wasSubmitted.current) emailRef.current?.focus()
    wasSubmitted.current = submitted
  }, [submitted])

  async function handleSubmit(event) {
    event.preventDefault()
    if (error || submitting) return

    setSubmitting(true)
    setFormError('')
    try {
      // The result is deliberately not inspected for account existence; the backend always answers alike.
      const result = await withMinDelay(requestPasswordReset(email.trim()))
      if (result.success) {
        // Fade the form out before swapping in the confirmation.
        setLeaving(true)
        await sleep(200)
        setSubmitted(true)
        setLeaving(false)
      } else setFormError(t('forgotPassword.failure'))
    } catch {
      setFormError(t('forgotPassword.failure'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      accent="bg-surface-yellow"
      leaving={leaving}
      quote={t('forgotPassword.quote')}
      blurb={t('forgotPassword.blurb')}
    >
      <p className="sr-only" role="status" aria-live="polite">{submitting ? t('forgotPassword.sendingResetLink') : ''}</p>
      {!submitted ? (
        <>
          <Link to="/sign-in" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:underline">
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>{t('forgotPassword.backToSignIn')}</Link>

          <div className="space-y-2.5">
            <h1 className="text-3xl font-semibold">{t('forgotPassword.forgotYourPassword')}</h1>
            <p className="text-muted-foreground">{t('forgotPassword.enterTheEmailAddressOnYourAccountAnd')}</p>
          </div>

          <form className="space-y-5" noValidate onSubmit={handleSubmit}>
            {formError && (
              <p className="rounded-lg px-3.5 py-2.5 text-sm bg-danger-bg text-danger" role="alert">
                {formError}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="forgot-email" className="text-sm font-medium text-foreground">{t('signIn.email')}</label>
              <input
                id="forgot-email"
                ref={emailRef}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                aria-invalid={Boolean(shownError)}
                aria-describedby={shownError ? 'forgot-email-error' : undefined}
                className={inputClass(shownError)}
              />
              <FieldError id="forgot-email-error" error={shownError} />
            </div>

            <button type="submit" aria-disabled={Boolean(error) || submitting || leaving} className={submitClass}>
              {submitting && <Spinner />}
              {submitting ? t('common.sending') : t('forgotPassword.sendResetLink')}
            </button>
          </form>

          <BackToSignIn />
        </>
      ) : (
        <div className="space-y-6">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center bg-primary text-primary-foreground">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
          </div>

          <div className="space-y-2.5">
            <h1 ref={confirmationRef} tabIndex={-1} className="text-3xl font-semibold outline-none">{t('forgotPassword.checkYourInbox')}</h1>
            <p className="text-muted-foreground">{t('forgotPassword.ifAnAccountExistsForTheAddressBelow')}</p>
            <p className="font-semibold text-base break-all">{email.trim()}</p>
          </div>

          <div className="rounded-2xl p-5 space-y-2 bg-surface-yellow border border-border">
            <p className="text-sm font-medium">{t('forgotPassword.didntReceiveIt')}</p>
            <ul className="text-sm space-y-1 text-muted-foreground">
              <li>{t('forgotPassword.checkYourSpamOrJunkFolder')}</li>
              <li>{t('forgotPassword.makeSureYouUsedTheRightEmailAddress')}</li>
              <li>{t('forgotPassword.allowUpTo5MinutesForTheEmail')}</li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => { setSubmitted(false); setEmail('') }}
              className="w-full py-3 rounded-xl font-medium text-sm transition-all duration-200 ease-out hover:opacity-80 bg-card border-[1.5px] border-border"
            >{t('forgotPassword.tryADifferentEmail')}</button>
            <button
              type="button"
              onClick={() => navigate('/sign-in')}
              className="w-full py-3 rounded-xl font-semibold text-sm transition-all duration-200 ease-out hover:opacity-90 bg-primary text-primary-foreground"
            >{t('forgotPassword.backToSignIn')}</button>
          </div>
        </div>
      )}
    </AuthShell>
  )
}