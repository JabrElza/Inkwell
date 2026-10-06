import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { fetchResetTokenState, resetPassword } from '../lib/api.js'
import AuthShell, { BackToSignIn, FieldError } from '../components/AuthShell.jsx'
import { inputClass, submitClass } from '../components/authFormStyles.js'

function validatePassword(password) {
  if (!password) return { level: 'warning', message: 'Please enter a password' }
  if (password.length < 8) return { level: 'danger', message: 'Please enter a password at least 8 characters long' }
  if (password.length >= 255) return { level: 'danger', message: 'Please enter a password shorter than 255 characters' }
  return null
}

function validateConfirm(password, confirmPassword) {
  if (!confirmPassword) return { level: 'warning', message: 'Please re-enter the password for confirmation' }
  if (confirmPassword !== password) return { level: 'danger', message: 'Please enter a matching password' }
  return null
}

export default function ResetPassword() {
  const navigate = useNavigate()
  const [tokenState, setTokenState] = useState('loading')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchResetTokenState()
      .then((state) => { if (!cancelled) setTokenState(state) })
      .catch(() => { if (!cancelled) setTokenState('none') })
    return () => { cancelled = true }
  }, [])

  const passwordError = validatePassword(password)
  const confirmError = validateConfirm(password, confirmPassword)

  async function handleSubmit(event) {
    event.preventDefault()
    if (passwordError || confirmError || submitting) return

    setSubmitting(true)
    setFormError('')
    try {
      const result = await resetPassword(password, confirmPassword)
      if (result.success) {
        navigate('/sign-in', { replace: true, state: { passwordChanged: true } })
      } else {
        // The token may have just been consumed or expired.
        const state = await fetchResetTokenState()
        if (state === 'valid') setFormError(result.error || 'Unable to reset your password. Please try again.')
        else setTokenState(state)
      }
    } catch {
      setFormError('Unable to reset your password. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (tokenState === 'loading') return null
  if (tokenState === 'none') return <Navigate to="/404" replace />

  return (
    <AuthShell
      quote="A fresh chapter starts with a secure account."
      blurb="Choose a new password and get back to the stories waiting for you."
    >
      {tokenState === 'invalid' ? (
        <div className="space-y-6">
          <h1 className="text-3xl font-semibold">Link expired</h1>
          <p className="text-muted-foreground">
            This token has either expired or been used already. Try sending another request to reset your password.
          </p>
          <button
            type="button"
            onClick={() => navigate('/forgot-password')}
            className="w-full py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90 active:scale-[0.98] bg-primary text-primary-foreground"
          >
            Send another request
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold">Reset Password</h1>
            <p className="text-muted-foreground">Enter and confirm your new password below.</p>
          </div>

          <form className="space-y-5" noValidate onSubmit={handleSubmit}>
            {formError && (
              <p className="rounded-lg px-3.5 py-2.5 text-sm bg-danger-bg text-danger" role="alert">
                {formError}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="reset-password" className="text-sm font-medium text-foreground">
                Password
              </label>
              <input
                id="reset-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? 'reset-password-error' : undefined}
                className={inputClass(passwordError)}
              />
              <FieldError id="reset-password-error" error={passwordError} />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="text-sm font-medium text-foreground">
                Confirm Password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                aria-invalid={Boolean(confirmError)}
                aria-describedby={confirmError ? 'confirm-password-error' : undefined}
                className={inputClass(confirmError)}
              />
              <FieldError id="confirm-password-error" error={confirmError} />
            </div>

            <button
              type="submit"
              disabled={Boolean(passwordError || confirmError) || submitting}
              className={submitClass}
            >
              {submitting ? 'Resetting…' : 'Reset Password'}
            </button>
          </form>

          <BackToSignIn />
        </>
      )}
    </AuthShell>
  )
}