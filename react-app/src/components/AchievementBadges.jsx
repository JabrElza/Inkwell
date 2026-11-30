import { useState } from 'react'

const badges = [
  { id: 'first_review', name: 'First Review', detail: 'Comment on another author’s story', symbol: '✎' },
  { id: 'five_reviews', name: 'Helpful Reader', detail: 'Comment five times on other authors’ stories', symbol: '✎' },
  { id: 'first_rating', name: 'First Rating', detail: 'Rate another author’s story', symbol: '★' },
  { id: 'five_ratings', name: 'Story Scout', detail: 'Rate five stories by other authors', symbol: '★' },
  { id: 'first_story', name: 'First Story', detail: 'Publish a story', symbol: '◈' },
  { id: 'three_stories', name: 'Storyteller', detail: 'Publish three stories', symbol: '◈' },
  { id: 'first_chapter', name: 'First Chapter', detail: 'Publish a chapter', symbol: '▤' },
  { id: 'five_chapters', name: 'Chapter Builder', detail: 'Publish five chapters', symbol: '▤' },
]

export default function AchievementBadges({ earnedBadges = [], showCatalog = true }) {
  const [expanded, setExpanded] = useState(false)
  const earned = new Set(Array.isArray(earnedBadges) ? earnedBadges : [])
  const earnedList = badges.filter((badge) => earned.has(badge.id))
  const visibleBadges = showCatalog && expanded ? badges : earnedList

  return (
    <section aria-labelledby="achievements-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="achievements-heading" className="text-lg">Achievements</h2>
        {showCatalog && <button
          type="button"
          aria-expanded={expanded}
          aria-controls="achievement-list"
          onClick={() => setExpanded((current) => !current)}
          className="rounded-lg px-2 py-1 text-sm font-medium text-foreground underline underline-offset-4 hover:bg-muted"
        >
          {expanded ? 'Show earned only' : earnedList.length === 0 ? 'See badges you can earn' : 'See all badges'}
        </button>}
      </div>
      {earnedList.length === 0 && (!showCatalog || !expanded) && (
        <p className="text-sm text-muted-foreground">No achievements earned yet.</p>
      )}
      <ul id="achievement-list" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {visibleBadges.map((badge) => {
          const unlocked = earned.has(badge.id)
          return (
            <li
              key={badge.id}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center ${unlocked ? 'border-border bg-surface-purple' : 'border-border bg-muted'}`}
              aria-label={`${badge.name}, ${unlocked ? 'earned' : 'locked'}. ${badge.detail}`}
            >
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-lg ${unlocked ? 'border-foreground/20 bg-background text-foreground' : 'border-border bg-background text-muted-foreground'}`}
              >
                {badge.symbol}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold leading-tight">{badge.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{unlocked ? 'Earned' : 'Locked'}</span>
                {expanded && <span className="mt-1 block text-xs leading-snug text-muted-foreground">{badge.detail}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
