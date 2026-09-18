import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

export default function SignUp() {
  const navigate = useNavigate()
  const [role, setRole] = useState('author')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    navigate('/sign-in')
  }

  const roleButtonClass = (active) =>
    `px-3 py-3 rounded-xl text-sm font-medium border-[1.5px] transition-all ${
      active ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border'
    }`

  return (
    <div className="flex-1 flex items-center justify-center p-8 bg-surface-purple">
      <div className="w-full max-w-md space-y-6 rounded-2xl p-10 bg-background">
        <div className="space-y-1.5">
          <span className="font-serif text-xl font-bold text-foreground">inkwell</span>
          <h1 className="text-2xl font-semibold">Start your journey</h1>
          <p className="text-muted-foreground">Join a community of authors and readers</p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Account type">
            <button
              type="button"
              className={roleButtonClass(role === 'author')}
              aria-pressed={role === 'author'}
              onClick={() => setRole('author')}
            >
              I&apos;m An Author
            </button>
            <button
              type="button"
              className={roleButtonClass(role === 'reader')}
              aria-pressed={role === 'reader'}
              onClick={() => setRole('reader')}
            >
              I&apos;m A Reader
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="signup-first-name" className="text-sm font-medium text-foreground">
                First name
              </label>
              <input
                id="signup-first-name"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="signup-last-name" className="text-sm font-medium text-foreground">
                Last name
              </label>
              <input
                id="signup-last-name"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-username" className="text-sm font-medium text-foreground">
              Username
            </label>
            <input
              id="signup-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="text-sm font-medium text-foreground">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-password" className="text-sm font-medium text-foreground">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all bg-card text-foreground border-[1.5px] border-border focus:border-primary"
            />
          </div>

          <button
            type="submit"
            className="w-full mt-2 py-3 rounded-xl font-semibold text-sm transition-all hover:opacity-90 bg-primary text-primary-foreground"
          >
            Create Account
          </button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/sign-in" className="font-semibold text-foreground hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}

