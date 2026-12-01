import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { signUp } from '../lib/api.js'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/useAuth.js'

const MAX_FIELD_LENGTH = 512

export default function SignUp() {
  const { t } = useTranslation()
  const fieldLengthError = t('signUp.fieldLengthError')
  const navigate = useNavigate()
  const { refresh } = useAuth()

  const [role, setRole] = useState('author')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const roleButtonClass = (active) =>
    `px-4 py-3 rounded-xl text-sm font-semibold border-[1.5px] transition-all ${
      active
        ? 'bg-primary text-primary-foreground border-primary'
        : 'bg-card text-foreground border-border hover:border-primary'
    }`

  function updateField(field, value, setValue, overLimit = value.length > MAX_FIELD_LENGTH) {
    setValue(value.slice(0, MAX_FIELD_LENGTH))
    setFieldErrors((current) => ({
      ...current,
      [field]: overLimit ? fieldLengthError : '',
    }))
  }

  function handlePaste(event, field, setValue) {
    const input = event.currentTarget
    const pastedText = event.clipboardData.getData('text')
    const selectionStart = input.selectionStart ?? input.value.length
    const selectionEnd = input.selectionEnd ?? input.value.length
    const nextValue =
      input.value.slice(0, selectionStart) +
      pastedText +
      input.value.slice(selectionEnd)

    if (nextValue.length <= MAX_FIELD_LENGTH) {
      return
    }

    event.preventDefault()
    updateField(field, nextValue, setValue, true)
    const cursorPosition = Math.min(selectionStart + pastedText.length, MAX_FIELD_LENGTH)
    requestAnimationFrame(() => {
      input.setSelectionRange(cursorPosition, cursorPosition)
    })
  }

  function validateForm() {
    const errors = {}

    if (fieldErrors.firstName === fieldLengthError || firstName.length > MAX_FIELD_LENGTH) {
      errors.firstName = fieldLengthError
    } else if (!firstName.trim()) {
      errors.firstName = t('signUp.firstNameRequired')
    }

    if (fieldErrors.lastName === fieldLengthError || lastName.length > MAX_FIELD_LENGTH) {
      errors.lastName = fieldLengthError
    } else if (!lastName.trim()) {
      errors.lastName = t('signUp.lastNameRequired')
    }

    if (fieldErrors.username === fieldLengthError || username.length > MAX_FIELD_LENGTH) {
      errors.username = fieldLengthError
    } else if (!username.trim()) {
      errors.username = t('signUp.usernameRequired')
    }

    if (fieldErrors.email === fieldLengthError || email.length > MAX_FIELD_LENGTH) {
      errors.email = fieldLengthError
    } else if (!email.trim()) {
      errors.email = t('signIn.emailRequired')
    } else {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

      if (!emailPattern.test(email.trim())) {
        errors.email = t('signUp.validEmailRequired')
      }
    }

    if (fieldErrors.password === fieldLengthError || password.length > MAX_FIELD_LENGTH) {
      errors.password = fieldLengthError
    } else if (!password) {
      errors.password = t('signIn.passwordRequired')
    } else if (password.length < 8) {
      errors.password = t('signUp.passwordLength')
    }

    setFieldErrors(errors)

    return Object.keys(errors).length === 0
  }

  async function handleSubmit(event) {
  event.preventDefault()
  setFormError('')

  if (!validateForm()) {
    return
  }

  if (submitting) {
    return
  }

  setSubmitting(true)

  try {
    const result = await signUp(
      firstName.trim(),
      lastName.trim(),
      username.trim(),
      email.trim(),
      password,
      role
    )

    if (!result.success) {
      const errorMessage = result.error || t('signUp.createError')

      if (errorMessage.toLowerCase().includes('email')) {
        setFieldErrors((current) => ({
          ...current,
          email: errorMessage,
        }))
      } else if (errorMessage.toLowerCase().includes('username')) {
        setFieldErrors((current) => ({
          ...current,
          username: errorMessage,
        }))
      } else {
        setFormError(errorMessage)
      }

      return
    }

    await refresh()
    navigate('/home', { replace: true })
  } catch {
    setFormError(t('signUp.createFailure'))
  } finally {
    setSubmitting(false)
  }
}

  return (
    <div className="flex flex-1 min-h-full bg-background">

      {/* Left side — Sign Up form */}
      <div className="flex-1 flex items-center justify-center px-6 py-10 lg:px-12">
        <div className="w-full max-w-md space-y-6">

          <div className="space-y-2">
            <span className="font-serif text-2xl font-bold tracking-tight text-foreground">
              inkwell
            </span>

            <h1 className="text-3xl font-semibold text-foreground">{t('signUp.startYourJourney')}</h1>

            <p className="text-muted-foreground">{t('signUp.createYourAccountAndBeginWritingToday')}</p>
          </div>

          <form
            className="space-y-4"
            noValidate
            onSubmit={handleSubmit}
          >
            {formError && (
  <p
    className="rounded-lg px-3.5 py-2.5 text-sm bg-danger-bg text-danger"
    role="alert"
  >
    {formError}
  </p>
)}

            {/* First and Last Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-first-name"
                  className="text-sm font-medium text-foreground"
                >{t('signUp.firstName')}</label>

                <input
                  id="signup-first-name"
                  type="text"
                  value={firstName}
                  maxLength={MAX_FIELD_LENGTH}
                  onPaste={(event) => handlePaste(event, 'firstName', setFirstName)}
                  onChange={(event) =>
                    updateField('firstName', event.target.value, setFirstName)
                  }
                  aria-invalid={Boolean(fieldErrors.firstName)}
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
                />

                {fieldErrors.firstName && (
                  <p className="text-xs text-danger" role="alert">
                    {fieldErrors.firstName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-last-name"
                  className="text-sm font-medium text-foreground"
                >{t('signUp.lastName')}</label>

                <input
                  id="signup-last-name"
                  type="text"
                  value={lastName}
                  maxLength={MAX_FIELD_LENGTH}
                  onPaste={(event) => handlePaste(event, 'lastName', setLastName)}
                  onChange={(event) =>
                    updateField('lastName', event.target.value, setLastName)
                  }
                  aria-invalid={Boolean(fieldErrors.lastName)}
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
                />

                {fieldErrors.lastName && (
                  <p className="text-xs text-danger" role="alert">
                    {fieldErrors.lastName}
                  </p>
                )}
              </div>

            </div>

            {/* Username */}
            <div className="space-y-1.5">
              <label
                htmlFor="signup-username"
                className="text-sm font-medium text-foreground"
              >{t('search.username')}</label>

              <input
                id="signup-username"
                type="text"
                value={username}
                maxLength={MAX_FIELD_LENGTH}
                onPaste={(event) => handlePaste(event, 'username', setUsername)}
                onChange={(event) =>
                  updateField('username', event.target.value, setUsername)
                }
                aria-invalid={Boolean(fieldErrors.username)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
              />

              {fieldErrors.username && (
                <p className="text-xs text-danger" role="alert">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <label
                htmlFor="signup-email"
                className="text-sm font-medium text-foreground"
              >{t('signIn.email')}</label>

              <input
                id="signup-email"
                type="email"
                value={email}
                maxLength={MAX_FIELD_LENGTH}
                onPaste={(event) => handlePaste(event, 'email', setEmail)}
                onChange={(event) =>
                  updateField('email', event.target.value, setEmail)
                }
                aria-invalid={Boolean(fieldErrors.email)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
              />

              {fieldErrors.email && (
                <p className="text-xs text-danger" role="alert">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="signup-password"
                  className="text-sm font-medium text-foreground"
                >{t('signIn.password')}</label>

                <span className="text-xs text-muted-foreground">{t('signUp.min8Characters')}</span>
              </div>

              <input
                id="signup-password"
                type="password"
                value={password}
                maxLength={MAX_FIELD_LENGTH}
                onPaste={(event) => handlePaste(event, 'password', setPassword)}
                onChange={(event) =>
                  updateField('password', event.target.value, setPassword)
                }
                aria-invalid={Boolean(fieldErrors.password)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
              />

              {fieldErrors.password && (
                <p className="text-xs text-danger" role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Author perks */}
            {role === 'author' && (
              <div className="rounded-xl p-4 bg-surface-purple border border-border">

                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('signUp.publishYourStoriesReceiveThoughtfulReviewsConnectWith')}</p>
              </div>
            )}

            {/* Create Account */}
            <button
  type="submit"
  disabled={submitting}
  className="w-full mt-2 py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed bg-primary text-primary-foreground"
>
  {submitting ? t('signUp.creating') : t('landing.createAccount')}
</button>

            {/* Terms */}
            <p className="text-center text-xs leading-relaxed text-muted-foreground">{t('signUp.byCreatingAnAccountYouAgreeToOur')}{' '}
              <Link
                to="/terms"
                state={{ from: '/sign-up' }}
                className="font-medium text-foreground hover:underline"
              >{t('navigation.terms')}</Link>{' '}{t('signUp.and')}{' '}
              <Link
                to="/privacy"
                state={{ from: '/sign-up' }}
                className="font-medium text-foreground hover:underline"
              >{t('navigation.privacy')}</Link>
              .
            </p>
          </form>

          <p className="text-center text-sm text-muted-foreground">{t('signUp.alreadyHaveAnAccount')}{' '}
            <Link
              to="/sign-in"
              className="font-semibold text-foreground hover:underline"
            >{t('signUp.signIn')}</Link>
          </p>

        </div>
      </div>

      {/* Right decorative panel */}
      <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-surface-yellow">

        <div className="relative z-10 flex flex-col justify-between w-full p-12">

          <div className="grid grid-cols-3 gap-6 text-center">
            <div>
              <p className="font-serif text-3xl font-bold text-foreground">{t('signUp.122k')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('landing.stats.stories')}</p>
            </div>

            <div>
              <p className="font-serif text-3xl font-bold text-foreground">{t('signUp.38k')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('landing.stats.authors')}</p>
            </div>

            <div>
              <p className="font-serif text-3xl font-bold text-foreground">{t('signUp.890k')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('landing.stats.reviews')}</p>
            </div>
          </div>

          <div className="max-w-md space-y-4">
            <blockquote className="font-serif text-3xl font-semibold leading-tight text-foreground">{t('signUp.inkwellChangedHowIThinkAboutFeedbackIve')}</blockquote>

            <p className="text-sm text-muted-foreground">{t('signUp.avaSinclairAuthor')}</p>
          </div>

        </div>

        {/* Decorative turquoise circle */}
        <div className="absolute -bottom-28 -right-28 w-96 h-96 rounded-full opacity-50 bg-primary" />
      </div>

    </div>
  )
}
