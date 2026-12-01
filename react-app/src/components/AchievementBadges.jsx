import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const badges = [
  { id: 'first_review' },
  { id: 'five_reviews' },
  { id: 'first_rating' },
  { id: 'five_ratings' },
  { id: 'first_story' },
  { id: 'three_stories' },
  { id: 'first_chapter' },
  { id: 'five_chapters' },
]

function BadgeIcon({ id }) {
  const shapes = {
    first_review: <><path d="M4 5h16v11H9l-5 4V5Z" /><path d="M8 9h8M8 12h5" /></>,
    five_reviews: <><path d="M4 5h16v11H9l-5 4V5Z" /><path d="m8 11 2 2 5-5" /></>,
    first_rating: <path d="m12 3 2.7 5.6 6.2.9-4.5 4.4 1.1 6.1-5.5-2.9-5.5 2.9 1.1-6.1-4.5-4.4 6.2-.9L12 3Z" />,
    five_ratings: <><path d="m12 3 2.1 4.4 4.9.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8L5 8.1l4.9-.7L12 3Z" /><path d="m4 18 1 1m14-1 1 1m-8-1v3" /></>,
    first_story: <><path d="M12 6c-2.1-1.5-5.1-1.8-9-1v13c3.9-.8 6.9-.5 9 1 2.1-1.5 5.1-1.8 9-1V5c-3.9-.8-6.9-.5-9 1Z" /><path d="M12 6v13" /></>,
    three_stories: <><path d="M5 4h12v14H5z" /><path d="M8 7h6M8 10h6M8 18v2h12V7h-3" /></>,
    first_chapter: <><path d="M6 3h9l3 3v15H6V3Z" /><path d="M15 3v4h3M9 11h6M9 14h6M9 17h4" /></>,
    five_chapters: <><path d="M7 3h9l3 3v13H7V3Z" /><path d="M16 3v4h3M4 7v14h12M10 11h6M10 14h6" /></>,
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {shapes[id]}
    </svg>
  )
}

export default function AchievementBadges({ earnedBadges = [], showCatalog = true }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const earned = new Set(Array.isArray(earnedBadges) ? earnedBadges : [])
  const earnedList = badges.filter((badge) => earned.has(badge.id))
  const visibleBadges = showCatalog && expanded ? badges : earnedList

  return (
    <section aria-labelledby="achievements-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="achievements-heading" className="text-lg">{t('achievementBadges.achievements')}</h2>
        {showCatalog && <button
          type="button"
          aria-expanded={expanded}
          aria-controls="achievement-list"
          onClick={() => setExpanded((current) => !current)}
          className="rounded-lg px-2 py-1 text-sm font-medium text-foreground underline underline-offset-4 hover:bg-muted"
        >
          {expanded ? t('achievementBadges.showEarnedOnly') : earnedList.length === 0 ? t('achievementBadges.seeEarnableBadges') : t('achievementBadges.seeAllBadges')}
        </button>}
      </div>
      {earnedList.length === 0 && (!showCatalog || !expanded) && (
        <p className="text-sm text-muted-foreground">{t('achievementBadges.noBadgesEarnedYet')}</p>
      )}
      <ul id="achievement-list" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {visibleBadges.map((badge) => {
          const unlocked = earned.has(badge.id)
          return (
            <li
              key={badge.id}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center ${unlocked ? 'border-border bg-surface-purple' : 'border-border bg-muted'}`}
              aria-label={t('achievementBadges.badgeLabel', {
                name: t(`achievementBadges.badges.${badge.id}.name`),
                status: t(unlocked ? 'achievementBadges.earned' : 'achievementBadges.locked'),
                detail: t(`achievementBadges.badges.${badge.id}.detail`),
              })}
            >
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-lg ${unlocked ? 'border-foreground/20 bg-background text-foreground' : 'border-border bg-background text-muted-foreground'}`}
              >
                <BadgeIcon id={badge.id} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold leading-tight">{t(`achievementBadges.badges.${badge.id}.name`)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t(unlocked ? 'achievementBadges.earned' : 'achievementBadges.locked')}</span>
                {expanded && <span className="mt-1 block text-xs leading-snug text-muted-foreground">{t(`achievementBadges.badges.${badge.id}.detail`)}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
