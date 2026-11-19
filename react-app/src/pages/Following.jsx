import { Link } from 'react-router-dom'
import StoryFeedPage from '../components/StoryFeedPage.jsx'
import { listFollowingFeedStories } from '../lib/storyRepository.js'

export default function Following() {
  return (
    <StoryFeedPage
      feedKey="following"
      loadStories={listFollowingFeedStories}
      title="Following"
      description="Stories from authors you follow."
      showRetry
      emptyContent={(
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-4 py-8 text-center sm:mt-12 sm:px-6 sm:py-12">
          <span className="mb-4 text-5xl sm:text-6xl" aria-hidden="true">💙</span>
          <p className="mb-2 text-base font-medium text-foreground">
            You're not following any authors yet. Follow authors to see their stories here.
          </p>
          <Link
            to="/home"
            className="inline-flex rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-200 hover:opacity-90 hover:shadow-lg active:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Explore Stories
          </Link>
        </div>
      )}
    />
  )
}
