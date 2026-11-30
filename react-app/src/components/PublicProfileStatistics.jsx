function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

export default function PublicProfileStatistics({ profile }) {
  const statistics = profile.statistics ?? {}
  const publishedStories = count(statistics.publishedStories) ?? profile.stories_authored.length
  const earnedBadges = Array.isArray(profile.earned_badges) ? profile.earned_badges.length : 0
  const items = [
    ['Published stories', publishedStories],
    ['Achievements', earnedBadges],
  ]

  const publishedChapters = count(statistics.publishedChapters)
  const followers = count(statistics.followers)
  if (publishedChapters !== null) items.push(['Published chapters', publishedChapters])
  if (followers !== null) items.push(['Followers', followers])

  return (
    <section aria-labelledby="profile-statistics-heading" className="space-y-3">
      <h2 id="profile-statistics-heading" className="text-lg font-semibold">Statistics</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-4 sm:grid-cols-4">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
