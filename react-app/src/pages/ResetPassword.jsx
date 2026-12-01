import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { fetchResetTokenState, resetPassword } from '../lib/api.js'
import AuthShell, { BackToSignIn, FieldError, Spinner } from '../components/AuthShell.jsx'
import useSettledError from '../components/useSettledError.js'
import { sleep, withMinDelay } from '../lib/timing.js'
import { inputClass, submitClass } from '../components/authFormStyles.js'
import { useTranslation } from 'react-i18next'

function validatePassword(password, t) {
  if (!password) return { level: 'warning', message: t('resetPassword.passwordRequired') }
  // Spread counts code points, so emoji count as one character like they do for users.
  const length = [...password].length
  if (length < 8) return { level: 'danger', message: t('resetPassword.passwordTooShort') }
  if (length >= 255) return { level: 'danger', message: t('resetPassword.passwordTooLong') }
  return null
}

function validateConfirm(password, confirmPassword, t) {
  if (!confirmPassword) return { level: 'warning', message: t('resetPassword.confirmRequired') }
  if (confirmPassword !== password) return { level: 'danger', message: t('resetPassword.confirmMismatch') }
  return null
}

export default function ResetPassword() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [tokenState, setTokenState] = useState('loading')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const expiredHeadingRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    fetchResetTokenState()
      .then((state) => { if (!cancelled) setTokenState(state) })
      .catch(() => { if (!cancelled) setTokenState('none') })
    return () => { cancelled = true }
  }, [])

  // The form (and its focused control) is replaced by the expired notice, so move focus to it.
  useEffect(() => {
    if (tokenState === 'invalid') expiredHeadingRef.current?.focus()
  }, [tokenState])

  const passwordError = validatePassword(password, t)
  const confirmError = validateConfirm(password, confirmPassword, t)
  const shownPasswordError = useSettledError(passwordError)
  const shownConfirmError = useSettledError(confirmError)

  async function handleSubmit(event) {
    event.preventDefault()
    if (passwordError || confirmError || submitting) return

    setSubmitting(true)
    setFormError('')
    try {
      const result = await withMinDelay(resetPassword(password, confirmPassword))
      if (result.success) {
        // Let the success state register before leaving the page.
        setDone(true)
        await sleep(600)
        navigate('/sign-in', { replace: true, state: { flash: t('resetPassword.changedSuccess') } })
      } else {
        // The token may have just been consumed or expired.
        const state = await fetchResetTokenState()
        if (state === 'valid') setFormError(result.error || t('resetPassword.failure'))
        else setTokenState(state)
      }
    } catch {
      setFormError(t('resetPassword.failure'))
    } finally {
      setSubmitting(false)
    }
  }

  if (tokenState === 'loading') return null
  if (tokenState === 'none') return <Navigate to="/404" replace />

  return (
    <AuthShell
      leaving={done}
      quote={t('resetPassword.quote')}
      blurb={t('resetPassword.blurb')}
    >
      <p className="sr-only" role="status" aria-live="polite">
        {done ? t('resetPassword.redirecting') : submitting ? t('resetPassword.resetting') : ''}
      </p>
      {tokenState === 'invalid' ? (
        <div className="space-y-6">
          <h1 ref={expiredHeadingRef} tabIndex={-1} className="text-3xl font-semibold outline-none">{t('resetPassword.linkExpired')}</h1>
          <p className="text-muted-foreground">{t('resetPassword.thisTokenHasEitherExpiredOrBeenUsed')}</p>
                      <p className="text-sm text-muted-foreground">{t('resetPassword.tipOpenTheEmailedLinkInTheSame')}</p>
          <button
            type="button"
            onClick={() => navigate('/forgot-password')}
            className="w-full py-3 rounded-xl font-semibold text-sm transition-all duration-200 ease-out hover:opacity-90 active:scale-[0.98] bg-primary text-primary-foreground"
          >{t('resetPassword.sendAnotherRequest')}</button>
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            <h1 className="text-3xl font-semibold">{t('resetPassword.resetPassword')}</h1>
            <p className="text-muted-foreground">{t('resetPassword.enterAndConfirmYourNewPasswordBelow')}</p>
          </div>

          <form className="space-y-5" noValidate onSubmit={handleSubmit}>
            {formError && (
              <p className="rounded-lg px-3.5 py-2.5 text-sm bg-danger-bg text-danger" role="alert">
                {formError}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="reset-password" className="text-sm font-medium text-foreground">{t('signIn.password')}</label>
              <input
                id="reset-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                aria-invalid={Boolean(shownPasswordError)}
                aria-describedby={shownPasswordError ? 'reset-password-error' : undefined}
                className={inputClass(shownPasswordError)}
              />
              <FieldError id="reset-password-error" error={shownPasswordError} />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="text-sm font-medium text-foreground">{t('resetPassword.confirmPassword')}</label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                aria-invalid={Boolean(shownConfirmError)}
                aria-describedby={shownConfirmError ? 'confirm-password-error' : undefined}
                className={inputClass(shownConfirmError)}
              />
              <FieldError id="confirm-password-error" error={shownConfirmError} />
            </div>

            <button
              type="submit"
              aria-disabled={Boolean(passwordError || confirmError) || submitting || done}
              className={submitClass}
            >
              {submitting && !done && <Spinner />}
              {done ? t('resetPassword.updated') : submitting ? t('resetPassword.resettingShort') : t('resetPassword.resetPassword')}
            </button>
          </form>

          <BackToSignIn />
        </>
      )}
    </AuthShell>
  )
}