import { Link } from 'react-router-dom'

// Shared two-panel layout used by the password recovery pages.
export default function AuthShell({ accent = 'bg-surface-purple', quote, blurb, children }) {
  return (
    <div className="flex flex-1 min-h-full bg-background">
      <div className={`hidden lg:flex flex-col justify-between w-1/2 p-12 relative overflow-hidden ${accent}`}>
        <span className="relative z-10 font-serif text-2xl font-bold tracking-tight text-foreground">inkwell</span>
        <div className="relative z-10 space-y-6">
          <blockquote className="font-serif text-4xl font-semibold leading-tight text-foreground">
            &ldquo;{quote}&rdquo;
          </blockquote>
          <p className="text-base text-muted-foreground max-w-[36ch]">{blurb}</p>
        </div>
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-40 bg-primary pointer-events-none" />
        <div className="absolute top-24 -right-12 w-48 h-48 rounded-full opacity-25 bg-surface-yellow pointer-events-none" />
      </div>

      <div className="flex-1 relative flex items-center justify-center p-8">
        <span className="lg:hidden absolute top-6 left-6 font-serif text-2xl font-bold text-foreground">inkwell</span>
        <div className="w-full max-w-md space-y-8">{children}</div>
      </div>
    </div>
  )
}

export function FieldError({ id, error }) {
  if (!error) return null
  return (
    <p id={id} className={`text-xs ${error.level === 'warning' ? 'text-warning' : 'text-danger'}`}>
      {error.message}
    </p>
  )
}

export function BackToSignIn() {
  return (
    <p className="text-center text-sm text-muted-foreground">
      Remember your password?{' '}
      <Link to="/sign-in" className="font-semibold text-foreground hover:underline">
        Sign in
      </Link>
    </p>
  )
}