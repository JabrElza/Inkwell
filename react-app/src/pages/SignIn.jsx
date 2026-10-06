import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { signIn } from '../lib/api.js'

export default function SignIn() {
  const navigate = useNavigate()
  const location = useLocation()
  const { refresh } = useAuth()
  const [showPasswordChanged, setShowPasswordChanged] = useState(Boolean(location.state?.passwordChanged))

  useEffect(() => {
    if (!location.state?.passwordChanged) return undefined
    // Drop the navigation state so a refresh doesn't show the notice again.
    window.history.replaceState({ ...window.history.state, usr: null }, '')
    const timer = setTimeout(() => setShowPasswordChanged(false), 2000)
    return () => clearTimeout(timer)
    // Mount-only: the notice is driven by the state present on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const errors = {}
    if (!email) errors.email = 'Email is required'
    if (!password) errors.password = 'Password is required'
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const result = await signIn(email, password)
      if (!result.success) {
        setFormError(result.error || 'Incorrect email or password')
        return
      }
      await refresh()
      navigate('/home', { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-1 min-h-full bg-background">
      {showPasswordChanged && (
        <div
          role="status"
          className="fixed top-4 right-4 z-50 rounded-xl px-4 py-3 text-sm font-medium shadow-lg bg-primary text-primary-foreground"
        >
          Password changed successfully
        </div>
      )}
      {/* Left panel — decorative, matches Figma design */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 relative overflow-hidden bg-surface-purple">
        <span className="relative z-10 font-serif text-2xl font-bold tracking-tight text-foreground">
          inkwell
        </span>
        <div className="relative z-10 space-y-6">
          <blockquote className="font-serif text-4xl font-semibold leading-tight text-foreground">
            &ldquo;Every great story begins with a single word.&rdquo;
          </blockquote>
          <p className="text-base text-muted-foreground max-w-[32ch]">
            Join thousands of authors sharing their worlds with readers who care.
          </p>
        </div>
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-40 bg-primary" />
        <div className="absolute top-24 -right-12 w-48 h-48 rounded-full opacity-25 bg-surface-yellow" />
      </div>

      {/* Right panel — form */}
      <div className="flex-1 relative flex items-center justify-center p-8">
        <span className="lg:hidden absolute top-6 left-6 font-serif text-2xl font-bold text-foreground">
          inkwell
        </span>
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold">Welcome back</h1>
            <p className="text-muted-foreground">Sign in to continue your story</p>
          </div>

          <form className="space-y-5" noValidate onSubmit={handleSubmit}>
            {formError && (
              <p className="rounded-lg px-3.5 py-2.5 text-sm bg-danger-bg text-danger" role="alert">
                {formError}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="signin-email" className="text-sm font-medium text-foreground">
                Email
              </label>
              <input
                id="signin-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
              />
              {fieldErrors.email && <p className="text-xs text-danger">{fieldErrors.email}</p>}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="signin-password" className="text-sm font-medium text-foreground">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs text-muted-foreground hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                id="signin-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary aria-invalid:border-danger"
              />
              {fieldErrors.password && <p className="text-xs text-danger">{fieldErrors.password}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed bg-primary text-primary-foreground"
            >
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <div className="flex items-center gap-3 text-xs text-muted-foreground before:content-[''] before:flex-1 before:h-px before:bg-border after:content-[''] after:flex-1 after:h-px after:bg-border">
            <span>or continue with</span>
          </div>

          <button
            type="button"
            className="w-full py-3 rounded-xl text-sm font-medium transition-all hover:opacity-85 bg-background text-foreground border-[1.5px] border-border"
          >
            Continue with Google
          </button>

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link to="/sign-up" className="font-semibold text-foreground hover:underline">
              Join inkwell
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}


