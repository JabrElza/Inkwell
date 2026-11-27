import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getChapterStatistics, getStoryStatistics } from '../lib/statisticsRepository.js'

const percent = value => value === null ? 'Not enough data' : `${Math.round(value * 100) / 100}%`
const chapterMetrics = statistics => [
  ['Views', statistics.views], ['Readers', statistics.uniqueReaders],
  ['Readers Finished', statistics.completedReaders], ['Completion Rate', percent(statistics.completionRate)],
]

export default function Statistics() {
  const { storyId } = useParams()
  const [result, setResult] = useState(null)
  const [detail, setDetail] = useState(null)
  const detailRequest = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    getStoryStatistics(storyId, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setResult({ storyId, data })
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ storyId, error: error.message })
      })
    return () => {
      controller.abort()
      detailRequest.current?.abort()
    }
  }, [storyId])

  async function showDetails(chapter) {
    detailRequest.current?.abort()
    const controller = new AbortController()
    detailRequest.current = controller
    setDetail({ storyId, chapter, loading: true })
    try {
      const data = await getChapterStatistics(storyId, chapter.chapterId, controller.signal)
      if (!controller.signal.aborted) setDetail({ storyId, chapter: data.chapter, data })
    } catch (error) {
      if (!controller.signal.aborted) setDetail({ storyId, chapter, error: error.message })
    }
  }

  const current = result?.storyId === storyId ? result : null
  const data = current?.data
  const selected = detail?.storyId === storyId ? detail : null
  const summary = data && [
    ['Total Views', data.statistics.totalViews], ['Unique Readers', data.statistics.uniqueReaders],
    ['Readers Finished', data.statistics.completedReaders], ['Completion Rate', percent(data.statistics.completionRate)],
    ['Average Rating', data.statistics.averageRating ?? 'Not rated yet'],
    ['Ratings', data.statistics.ratingCount], ['Comments', data.statistics.commentCount],
  ]

  return (
    <main className="mx-auto w-full max-w-6xl min-w-0 space-y-6 px-4 py-8">
      <Link to="/profile" className="text-sm font-semibold text-primary underline">Back to Profile</Link>
      {!current && <p role="status">Loading story statistics…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {data && <>
        <h1 className="break-words text-3xl font-bold">{data.story.storyTitle}</h1>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Reader activity tracked since {new Intl.DateTimeFormat('en-US', {
            month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
          }).format(new Date(data.trackingStartedAt))}</p>
          <p>Ratings and comments include existing feedback.</p>
          <p>Completion is recorded at 90% of a chapter; story completion uses the final published chapter.</p>
        </div>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summary.map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-2xl font-semibold">{value}</dd>
          </div>)}
        </dl>
        {data.statistics.totalViews === 0 && <p>More statistics will appear as readers interact with your story</p>}
        <section className="min-w-0 space-y-4" aria-labelledby="chapter-statistics-heading">
          <h2 id="chapter-statistics-heading" className="text-xl font-semibold">Chapter Statistics</h2>
          {data.chapters.length === 0 ? <p>No published chapters yet.</p> : <div
            className="max-w-full overflow-x-auto rounded-xl border border-border"
            role="region" aria-label="Chapter statistics table" tabIndex={0}
          >
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-muted"><tr>
                {['Chapter', 'Views', 'Readers', 'Readers Finished', 'Completion Rate', 'Details'].map(label =>
                  <th key={label} scope="col" className="p-3">{label}</th>)}
              </tr></thead>
              <tbody>{[...data.chapters].sort((a, b) => a.chapterNum - b.chapterNum || a.chapterId - b.chapterId).map(chapter =>
                <tr key={chapter.chapterId} className="border-t border-border">
                  <th scope="row" className="max-w-72 whitespace-normal break-words p-3">{chapter.chapterTitle}</th>
                  {chapterMetrics(chapter.statistics).map(([label, value]) => <td key={label} className="p-3">{value}</td>)}
                  <td className="p-3"><button type="button"
                    className="relative rounded-md border border-border px-3 py-2 font-semibold hover:bg-muted"
                    aria-expanded={selected?.chapter.chapterId === chapter.chapterId}
                    aria-controls="chapter-statistics-detail" onClick={() => showDetails(chapter)}
                  >View Details<span className="sr-only"> for {chapter.chapterTitle}</span></button></td>
                </tr>)}</tbody>
            </table>
          </div>}
          {selected && <section id="chapter-statistics-detail" aria-labelledby="chapter-detail-heading"
            className="space-y-3 rounded-xl border border-border bg-card p-4" aria-live="polite">
            <h3 id="chapter-detail-heading" className="break-words text-lg font-semibold">{selected.chapter.chapterTitle}</h3>
            {selected.loading && <p role="status">Loading chapter statistics…</p>}
            {selected.error && <p role="alert">{selected.error}</p>}
            {selected.data && <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {chapterMetrics(selected.data.statistics).map(([label, value]) => <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd>
              </div>)}
            </dl>}
          </section>}
        </section>
      </>}
    </main>
  )
}
