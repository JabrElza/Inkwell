import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function ResetPassword() {
  const navigate = useNavigate();
  const onNavigate = page => navigate(page === 'signin' ? '/sign-in' : '/');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();

    if (password !== confirmPassword) return;

    onNavigate('signin');
  };

  const passwordsDoNotMatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--background)' }}>
      {/* Left panel â€” decorative */}
      <div
        className="hidden lg:flex flex-col justify-between w-1/2 p-12 relative overflow-hidden"
        style={{ background: 'var(--surface-purple)' }}
      >
        <div className="relative z-10">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
          >
            inkwell
          </button>
        </div>
        <div className="relative z-10 space-y-6">
          <blockquote
            className="text-4xl font-semibold leading-tight"
            style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
          >
            "A fresh chapter starts with a secure account."
          </blockquote>
          <p className="text-base" style={{ color: 'var(--muted-foreground)' }}>
            Choose a new password and get back to the stories waiting for you.
          </p>
        </div>
        <div
          className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-40"
          style={{ background: 'var(--primary)' }}
        />
        <div
          className="absolute top-24 -right-12 w-48 h-48 rounded-full opacity-25"
          style={{ background: 'var(--surface-yellow)' }}
        />
      </div>

      {/* Right panel â€” form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden text-center">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="text-3xl font-bold"
              style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
            >
              inkwell
            </button>
          </div>

          <div className="space-y-2">
            <h1
              className="text-3xl font-semibold"
              style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
            >
              Reset Password
            </h1>
            <p style={{ color: 'var(--muted-foreground)' }}>
              Enter and confirm your new password below.
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                htmlFor="reset-password"
                className="text-sm font-medium"
                style={{ color: 'var(--foreground)' }}
              >
                Password
              </label>
              <input
                id="reset-password"
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                autoComplete="new-password"
                minLength={8}
                required
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={{
                  background: 'var(--card)',
                  border: '1.5px solid var(--border)',
                  color: 'var(--foreground)',
                }}
                onFocus={event => (event.target.style.borderColor = 'var(--primary)')}
                onBlur={event => (event.target.style.borderColor = 'var(--border)')}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-password"
                className="text-sm font-medium"
                style={{ color: 'var(--foreground)' }}
              >
                Confirm Password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                autoComplete="new-password"
                minLength={8}
                required
                aria-invalid={passwordsDoNotMatch}
                aria-describedby={passwordsDoNotMatch ? 'password-match-error' : undefined}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={{
                  background: 'var(--card)',
                  border: `1.5px solid ${
                    passwordsDoNotMatch ? 'var(--muted-foreground)' : 'var(--border)'
                  }`,
                  color: 'var(--foreground)',
                }}
                onFocus={event => {
                  if (!passwordsDoNotMatch) {
                    event.target.style.borderColor = 'var(--primary)';
                  }
                }}
                onBlur={event => {
                  if (!passwordsDoNotMatch) {
                    event.target.style.borderColor = 'var(--border)';
                  }
                }}
              />
              {passwordsDoNotMatch && (
                <p
                  id="password-match-error"
                  className="text-xs"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  Passwords do not match.
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90 active:scale-[0.98]"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              Reset Password
            </button>
          </form>

          <p className="text-center text-sm" style={{ color: 'var(--muted-foreground)' }}>
            Remember your password?{' '}
            <button
              type="button"
              onClick={() => onNavigate('signin')}
              className="font-semibold hover:underline"
              style={{ color: 'var(--foreground)' }}
            >
              Sign in
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

