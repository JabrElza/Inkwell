import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listFeedStories } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'

export default function Home() {
  const [stories, setStories] = useState([])

  useEffect(() => {
    let active = true
    listFeedStories().then((result) => {
      if (active) setStories(result)
    })
    return () => { active = false }
  }, [])

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-8">
      <h1 className="text-3xl">Recommended for You</h1>
      <p className="mt-2 text-sm text-muted-foreground">Choose a story to read.</p>

      <div className="mt-7 grid gap-5 md:grid-cols-2">
        {stories.map((story) => (
          <article key={story.storyId} className="flex gap-4 rounded-lg border border-border bg-card p-4 sm:p-5">
            <img
              src={story.coverUrl || placeholderCover}
              alt={`Cover of ${story.storyTitle}`}
              className="h-36 w-24 flex-none rounded object-cover"
            />
            <div className="flex min-w-0 flex-col items-start">
              <span className="text-xs text-muted-foreground">{story.genre}</span>
              <h2 className="mt-1 text-xl leading-tight">{story.storyTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">by {story.author}</p>
              <p className="mt-2 line-clamp-2 text-sm">{story.description}</p>
              <Link
                to={`/story/${story.storyId}`}
                className="mt-auto inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Read
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
