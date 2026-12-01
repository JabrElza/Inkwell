import { useTranslation } from 'react-i18next'

function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function StatisticIcon({ type }) {
  const shapes = {
    publishedStories: <><path d="M12 6c-2.1-1.5-5.1-1.8-9-1v13c3.9-.8 6.9-.5 9 1 2.1-1.5 5.1-1.8 9-1V5c-3.9-.8-6.9-.5-9 1Z" /><path d="M12 6v13" /></>,
    badgesEarned: <><circle cx="12" cy="9" r="5" /><path d="m8.5 13-2 8 5.5-2 5.5 2-2-8" /></>,
    publishedChapters: <><path d="M6 3h9l3 3v15H6V3Z" /><path d="M15 3v4h3M9 11h6M9 14h6M9 17h4" /></>,
    followers: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2H3ZM17 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 4v2h-3" /></>,
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" className="shrink-0" style={{ marginRight: 6 }} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {shapes[type]}
    </svg>
  )
}

export default function PublicProfileStatistics({ profile }) {
  const { t } = useTranslation()
  const statistics = profile.statistics ?? {}
  const publishedStories = count(statistics.publishedStories) ?? profile.stories_authored.length
  const earnedBadges = Array.isArray(profile.earned_badges) ? profile.earned_badges.length : 0
  const items = [
    ['publishedStories', publishedStories],
    ['badgesEarned', earnedBadges],
  ]

  const publishedChapters = count(statistics.publishedChapters)
  const followers = count(statistics.followers)
  if (publishedChapters !== null) items.push(['publishedChapters', publishedChapters])
  if (followers !== null) items.push(['followers', followers])

  return (
    <section aria-labelledby="profile-statistics-heading" className="space-y-3">
      <h2 id="profile-statistics-heading" className="text-lg font-semibold">{t('profile.statisticsTitle')}</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-4 sm:grid-cols-4">
        {items.map(([type, value]) => (
          <div key={type} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <StatisticIcon type={type} />
              <span>{t(`profile.${type}`)}</span>
            </dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
