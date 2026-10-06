import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const onNavigate = page => navigate(page === 'signin' ? '/sign-in' : '/');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--background)' }}>
      {/* Left decorative panel */}
      <div
        className="hidden lg:flex flex-col justify-between w-1/2 p-12 relative overflow-hidden"
        style={{ background: 'var(--surface-yellow)' }}
      >
        <div className="relative z-10">
          <button
            onClick={() => onNavigate('landing')}
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
          >
            inkwell
          </button>
        </div>
        <div className="relative z-10 space-y-6">
          <blockquote
            className="text-3xl font-semibold leading-tight"
            style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
          >
            "Every writer forgets a password eventually."
          </blockquote>
          <p style={{ color: 'var(--muted-foreground)' }}>
            Don't worry â€” your stories are safe. We'll send you a link to get back in.
          </p>
        </div>
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-35 pointer-events-none" style={{ background: 'var(--primary)' }} />
        <div className="absolute top-24 -right-12 w-48 h-48 rounded-full opacity-20 pointer-events-none" style={{ background: 'var(--surface-purple)' }} />
      </div>

      {/* Right panel â€” form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          {/* Mobile logo */}
          <div className="lg:hidden">
            <button
              onClick={() => onNavigate('landing')}
              className="text-3xl font-bold"
              style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
            >
              inkwell
            </button>
          </div>

          {/* Back link */}
          <button
            onClick={() => onNavigate('signin')}
            className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
            style={{ color: 'var(--muted-foreground)' }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
            Back to Sign In
          </button>

          {!submitted ? (
            <>
              <div className="space-y-2">
                <h1
                  className="text-3xl font-semibold"
                  style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
                >
                  Forgot your password?
                </h1>
                <p style={{ color: 'var(--muted-foreground)' }}>
                  Enter the email address on your account and we'll send you a link to reset your password.
                </p>
              </div>

              <form className="space-y-5" onSubmit={handleSubmit}>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                    Email address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setError(''); }}
                    placeholder="you@example.com"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                    style={{
                      background: 'var(--card)',
                      border: `1.5px solid ${error ? '#ef4444' : 'var(--border)'}`,
                      color: 'var(--foreground)',
                    }}
                    onFocus={e => { if (!error) e.target.style.borderColor = 'var(--primary)'; }}
                    onBlur={e => { if (!error) e.target.style.borderColor = 'var(--border)'; }}
                    autoFocus
                  />
                  {error && (
                    <p className="text-xs" style={{ color: '#ef4444' }}>{error}</p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90 active:scale-[0.98]"
                  style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                >
                  Send Reset Link
                </button>
              </form>

              <p className="text-center text-sm" style={{ color: 'var(--muted-foreground)' }}>
                Remember your password?{' '}
                <button
                  onClick={() => onNavigate('signin')}
                  className="font-semibold hover:underline"
                  style={{ color: 'var(--foreground)' }}
                >
                  Sign in
                </button>
              </p>
            </>
          ) : (
            /* Success state */
            <div className="space-y-6">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center"
                style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                  <polyline points="22,6 12,13 2,6"/>
                </svg>
              </div>

              <div className="space-y-2">
                <h1
                  className="text-3xl font-semibold"
                  style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
                >
                  Check your inbox
                </h1>
                <p style={{ color: 'var(--muted-foreground)' }}>
                  We've sent password reset instructions to:
                </p>
                <p className="font-semibold text-base" style={{ color: 'var(--foreground)' }}>
                  {email}
                </p>
              </div>

              <div
                className="rounded-2xl p-5 space-y-2"
                style={{ background: 'var(--surface-yellow)', border: '1px solid var(--border)' }}
              >
                <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>Didn't receive it?</p>
                <ul className="text-sm space-y-1" style={{ color: 'var(--muted-foreground)' }}>
                  <li>â€¢ Check your spam or junk folder</li>
                  <li>â€¢ Make sure you used the right email address</li>
                  <li>â€¢ Allow up to 5 minutes for the email to arrive</li>
                </ul>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  onClick={() => { setSubmitted(false); setEmail(''); }}
                  className="w-full py-3 rounded-xl font-medium text-sm transition-all hover:opacity-80"
                  style={{ background: 'var(--card)', border: '1.5px solid var(--border)', color: 'var(--foreground)' }}
                >
                  Try a different email
                </button>
                <button
                  onClick={() => onNavigate('signin')}
                  className="w-full py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90"
                  style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

