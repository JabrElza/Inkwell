import { useLayoutEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

export default function About() {
  const { loading, guest } = useAuth()

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [])

  return (
    <div className="flex-1 bg-background">
      {!loading && guest && (
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4 sm:px-8">
          <Link to="/" className="font-serif text-xl font-bold tracking-tight" aria-label="Inkwell home">inkwell</Link>
          <nav aria-label="About page navigation" className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            <Link to="/" className="hover:underline">Back to home</Link>
            <Link to="/sign-in" className="hover:underline">Sign In</Link>
            <Link to="/sign-up" className="rounded-lg bg-primary px-4 py-2.5 text-primary-foreground hover:brightness-95">Create Account</Link>
          </nav>
        </header>
      )}

      <main>
        <section className="border-b border-border bg-surface-purple px-6 py-16 sm:py-20">
          <div className="mx-auto max-w-4xl">
            {!loading && !guest && (
              <Link to="/home" className="mb-6 inline-flex text-sm font-semibold hover:underline">
                &larr; Back to Feed
              </Link>
            )}
            <h1 className="text-4xl sm:text-5xl">About Inkwell</h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed">
              We built Inkwell because we believe great stories deserve great readers — and that writers can help each other make those stories better.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-4xl space-y-14 px-6 py-14 sm:py-20">
          <section aria-labelledby="mission-heading">
            <h2 id="mission-heading" className="text-3xl">Our mission</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
              Inkwell gives authors a place to write and publish stories chapter by chapter. Readers can discover those stories, follow along, and share their thoughts.
            </p>
          </section>

          <section aria-labelledby="authors-heading">
            <h2 id="authors-heading" className="text-3xl">Authors helping authors</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
              Authors can read each other’s work and leave comments on a story. Specific feedback on a chapter gives its writer something useful to carry into the next one.
            </p>
          </section>

          <section aria-labelledby="audience-heading">
            <h2 id="audience-heading" className="text-3xl">Who Inkwell is for</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
              You can come here to write your first chapter, keep working on a draft, or find something new to read. Browse by genre and open a story whenever one catches your interest.
            </p>
          </section>

          {!loading && guest && (
            <section aria-labelledby="join-heading" className="border-t border-border pt-10">
              <h2 id="join-heading" className="text-3xl">Ready to join?</h2>
              <p className="mt-4 text-muted-foreground">Start writing, reading, and connecting with other authors.</p>
              <Link to="/sign-up" className="mt-6 inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground hover:brightness-95">
                Create Account
              </Link>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
