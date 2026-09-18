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
      <header className="sticky top-0 z-10 flex items-center justify-between px-8 py-4 backdrop-blur-sm bg-background/90 border-b border-border">
        <span className="font-serif text-xl font-bold tracking-tight">inkwell</span>
        <div className="flex gap-2.5">
          <Link
            to="/sign-in"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-85 text-foreground border-[1.5px] border-border"
          >
            Sign In
          </Link>
          <Link
            to="/sign-up"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:opacity-85 bg-primary text-primary-foreground"
          >
            Create Account
          </Link>
        </div>
      </header>

      <section className="flex flex-col items-center gap-6 text-center px-6 py-20 bg-surface-purple">
        <div className="inline-flex px-4 py-1.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">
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
            className="px-8 py-3.5 rounded-xl font-semibold text-base transition-all hover:opacity-90 active:scale-[0.98] bg-foreground text-background"
          >
            Start Writing Free
          </Link>
          <Link
            to="/sign-in"
            className="px-8 py-3.5 rounded-xl font-medium text-base transition-all hover:opacity-80 border-[1.5px] border-foreground text-foreground"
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
            <div key={title} className="space-y-2.5 text-left rounded-2xl p-6 bg-background border border-border">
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
          className="px-8 py-3.5 rounded-xl font-semibold text-base transition-all hover:opacity-90 active:scale-[0.98] bg-foreground text-background"
        >
          Create Your Free Account
        </Link>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 px-8 py-8 border-t border-border">
        <span className="font-serif text-lg font-bold">inkwell</span>
        <nav className="flex gap-5 text-sm">
          <Link to="/sign-in" className="text-muted-foreground hover:underline">Sign In</Link>
          <Link to="/sign-up" className="text-muted-foreground hover:underline">Create Account</Link>
        </nav>
        <p className="text-xs text-muted-foreground">© 2026 Inkwell</p>
      </footer>
    </div>
  )
}


