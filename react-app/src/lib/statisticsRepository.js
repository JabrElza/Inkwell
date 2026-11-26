const count = value => Number.isSafeInteger(value) && value >= 0
const id = value => Number.isSafeInteger(value) && value > 0
const text = value => typeof value === 'string' && value.trim().length > 0
const nullableNumber = (value, max) => value === null
  || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max)

function validMetrics(value, story = false) {
  return value && count(value[story ? 'totalViews' : 'views'])
    && count(value.uniqueReaders) && count(value.completedReaders)
    && value.completedReaders <= value.uniqueReaders
    && nullableNumber(value.completionRate, 100)
    && (value.uniqueReaders === 0 ? value.completionRate === null : value.completionRate !== null)
    && (!story || (nullableNumber(value.averageRating, 5)
      && count(value.ratingCount) && count(value.commentCount)
      && (value.ratingCount === 0 ? value.averageRating === null : value.averageRating !== null)))
}

function validChapter(chapter) {
  return chapter && id(chapter.chapterId) && id(chapter.chapterNum) && text(chapter.chapterTitle)
}

async function getStatistics(endpoint, parameter, resourceId, validate, signal) {
  const message = `Unable to load ${parameter === 'storyId' ? 'story' : 'chapter'} statistics.`
  try {
    const response = await fetch(`backend/${endpoint}.php?${new URLSearchParams({ [parameter]: resourceId })}`, {
      credentials: 'include', cache: 'no-store', signal,
    })
    const data = await response.json()
    if (!response.ok || data.success !== true || !validate(data)) throw new Error(message)
    return data
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(message, { cause: error })
  }
}

export function getStoryStatistics(storyId, signal) {
  return getStatistics('GetStoryStatistics', 'storyId', storyId, data => (
    data.story?.storyId === Number(storyId) && text(data.story.storyTitle)
    && typeof data.trackingStartedAt === 'string'
    && Number.isFinite(Date.parse(data.trackingStartedAt))
    && validMetrics(data.statistics, true) && Array.isArray(data.chapters)
    && data.chapters.every(chapter => validChapter(chapter) && validMetrics(chapter.statistics))
    && new Set(data.chapters.map(chapter => chapter.chapterId)).size === data.chapters.length
  ), signal)
}

export function getChapterStatistics(storyId, chapterId, signal) {
  return getStatistics('GetChapterStatistics', 'chapterId', chapterId, data => (
    data.storyId === Number(storyId) && data.chapter?.chapterId === Number(chapterId)
    && validChapter(data.chapter) && validMetrics(data.statistics)
  ), signal)
}

export async function recordReadingVisit(visit) {
  // Keep the serialized event unchanged for retries, including the CSRF wrapper's retry.
  const body = JSON.stringify(visit)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const response = await fetch('backend/RecordReadingVisit.php', {
        method: 'POST', credentials: 'include', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body, signal: controller.signal,
      })
      if (response.status >= 500 && attempt === 0) continue
      const data = await response.json()
      if (!response.ok || data.success !== true || typeof data.recorded !== 'boolean') {
        return false
      }
      return true
    } catch {
      if (attempt === 1) return false
    } finally {
      clearTimeout(timeout)
    }
  }
  return false
}
