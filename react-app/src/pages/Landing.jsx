import { Link } from 'react-router-dom'

const STATS = [
  { value: '142K+', label: 'Stories published' },
  { value: '38K', label: 'Active authors' },
  { value: '890K+', label: 'Reviews exchanged' },
  { value: '97%', label: 'Authors say reviews improved their craft' },
]

const FEATURES = [
  {
    title: 'Write & Publish',
    description: 'A full-featured editor lets you draft, format, and publish chapters at your own pace — with autosave and collaboration built in.',
  },
  {
    title: 'Discover Stories',
    description: 'Browse thousands of stories across every genre. Curated recommendations improve the more you read and engage.',
  },
  {
    title: 'Authors Helping Authors',
    description: "Review another writer's work and your own stories rise in the discovery queue — giving back has a real, measurable payoff.",
  },
  {
    title: 'Collaborate',
    description: 'Invite co-authors to your story, share inline suggestions, and build something bigger than either of you could alone.',
  },
]

export default function Landing() {
  return (
    <div className="flex-1 flex flex-col bg-background">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background/95 px-6 py-4 sm:px-8">
        <span className="font-serif text-xl font-bold tracking-tight">inkwell</span>
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Link to="/about" className="px-2 py-2.5 text-sm font-semibold text-foreground hover:underline">About</Link>
          <Link to="/terms" state={{ from: '/' }} className="px-2 py-2.5 text-sm font-semibold text-foreground hover:underline">Terms</Link>
          <Link to="/privacy" state={{ from: '/' }} className="px-2 py-2.5 text-sm font-semibold text-foreground hover:underline">Privacy</Link>
          <Link
            to="/sign-in"
            className="inline-flex items-center justify-center rounded-lg border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            Sign In
          </Link>
          <Link
            to="/sign-up"
            className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            Create Account
          </Link>
        </div>
      </header>

      <section className="flex flex-col items-center gap-6 text-center px-6 py-20 bg-surface-purple">
        <div className="inline-flex rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">
          Authors helping authors — since 2024
        </div>
        <h1 className="max-w-2xl text-5xl leading-tight">Your stories deserve to be read.</h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
          Inkwell is a platform where authors publish, collaborate, and grow — and where reading and
          reviewing your peers' work puts your own stories in front of more readers.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/sign-up"
            className="rounded-lg bg-foreground px-8 py-3.5 text-base font-semibold text-background transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            Create Account
          </Link>
          <Link
            to="/sign-in"
            className="rounded-lg border border-foreground px-8 py-3.5 text-base font-medium text-foreground transition-colors hover:bg-background/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            Sign In
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">Free forever for readers and authors. No credit card required.</p>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-8 max-w-4xl mx-auto w-full text-center px-6 py-10 bg-surface-yellow border-b border-border">
        {STATS.map(({ value, label }) => (
          <div key={label}>
            <div className="font-serif text-3xl font-bold">{value}</div>
            <div className="text-xs mt-1 text-muted-foreground">{label}</div>
          </div>
        ))}
      </section>

      <section className="flex flex-col items-center gap-10 px-6 py-16 bg-surface-purple">
        <h2 className="text-3xl font-semibold text-center">Everything authors need</h2>
        <div className="grid sm:grid-cols-2 gap-4 max-w-4xl w-full">
          {FEATURES.map(({ title, description }) => (
            <div key={title} className="space-y-2.5 rounded-xl border border-border bg-background p-6 text-left">
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col items-center gap-5 text-center px-6 py-20 bg-surface-yellow">
        <h2 className="text-4xl font-semibold">Ready to write your first chapter?</h2>
        <p className="max-w-md text-muted-foreground">
          Join a community of authors who read, review, and lift each other up.
        </p>
        <Link
          to="/sign-up"
          className="rounded-lg bg-foreground px-8 py-3.5 text-base font-semibold text-background transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
        >
          Create Your Free Account
        </Link>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 px-8 py-8 border-t border-border">
        <span className="font-serif text-lg font-bold">inkwell</span>
        <nav className="flex gap-5 text-sm">
          <Link to="/about" className="text-muted-foreground hover:underline">About Us</Link>
          <Link to="/sign-in" className="text-muted-foreground hover:underline">Sign In</Link>
          <Link to="/sign-up" className="text-muted-foreground hover:underline">Create Account</Link>
        </nav>
        <p className="text-xs text-muted-foreground">© 2026 Inkwell</p>
      </footer>
    </div>
  )
}

