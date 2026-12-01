import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const badges = [
  { id: 'first_review', symbol: '✎' },
  { id: 'five_reviews', symbol: '✎' },
  { id: 'first_rating', symbol: '★' },
  { id: 'five_ratings', symbol: '★' },
  { id: 'first_story', symbol: '◈' },
  { id: 'three_stories', symbol: '◈' },
  { id: 'first_chapter', symbol: '▤' },
  { id: 'five_chapters', symbol: '▤' },
]

export default function AchievementBadges({ earnedBadges = [] }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const earned = new Set(earnedBadges)
  const earnedList = badges.filter((badge) => earned.has(badge.id))
  const visibleBadges = expanded ? badges : earnedList

  return (
    <section aria-labelledby="achievements-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="achievements-heading" className="text-lg">{t('achievementBadges.achievements')}</h2>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="achievement-list"
          onClick={() => setExpanded((current) => !current)}
          className="rounded-lg px-2 py-1 text-sm font-medium text-foreground underline underline-offset-4 hover:bg-muted"
        >
          {expanded ? t('achievementBadges.showEarnedOnly') : earnedList.length === 0 ? t('achievementBadges.seeEarnableBadges') : t('achievementBadges.seeAllBadges')}
        </button>
      </div>
      {earnedList.length === 0 && !expanded && (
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
                {badge.symbol}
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
