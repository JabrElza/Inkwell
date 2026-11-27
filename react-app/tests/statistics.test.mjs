import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { getChapterStatistics, getStoryStatistics, recordReadingVisit } from '../src/lib/statisticsRepository.js'
import { createReadingVisitTracker } from '../src/lib/readingVisitTracker.js'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })
const metrics = { views: 8, uniqueReaders: 4, completedReaders: 3, completionRate: 75 }
const chapter = { chapterId: 127011, chapterNum: 1, chapterTitle: 'Chapter 1', statistics: metrics }
const active = {
  success: true, story: { storyId: 12701, storyTitle: 'Statistics Test Story' },
  trackingStartedAt: '2026-11-25T00:00:00Z',
  statistics: { totalViews: 10, uniqueReaders: 4, completedReaders: 2, completionRate: 50,
    averageRating: 4.5, ratingCount: 2, commentCount: 2 },
  chapters: [chapter],
}
const respond = (body, status = 200) => new Response(JSON.stringify(body), { status })

test('story and chapter requests use their exact IDs, session credentials and no-store', async () => {
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return respond(url.includes('GetStory') ? active : { success: true, storyId: 12701, chapter, statistics: metrics })
  }
  assert.deepEqual(await getStoryStatistics('12701'), active)
  assert.deepEqual((await getChapterStatistics('12701', 127011)).statistics, metrics)
  assert.deepEqual(requests.map(request => request.url), [
    'backend/GetStoryStatistics.php?storyId=12701', 'backend/GetChapterStatistics.php?chapterId=127011',
  ])
  for (const { options } of requests) {
    assert.equal(options.credentials, 'include')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.body, undefined)
  }
})

test('zero counts, null calculations, zero percent, and empty chapters stay distinct', async () => {
  const empty = structuredClone(active)
  empty.chapters = []
  empty.statistics = { totalViews: 0, uniqueReaders: 0, completedReaders: 0, completionRate: null,
    averageRating: null, ratingCount: 0, commentCount: 0 }
  globalThis.fetch = async () => respond(empty)
  assert.deepEqual(await getStoryStatistics(12701), empty)
  empty.statistics.totalViews = 1
  empty.statistics.uniqueReaders = 1
  empty.statistics.completionRate = 0
  assert.equal((await getStoryStatistics(12701)).statistics.completionRate, 0)
})

test('missing, malformed, failed and wrong-story responses fail instead of fabricating zeroes', async () => {
  const missing = structuredClone(active)
  delete missing.statistics.uniqueReaders
  const malformed = structuredClone(active)
  malformed.statistics.totalViews = 'ten'
  const wrongStory = structuredClone(active)
  wrongStory.story.storyId = 12702
  for (const body of [missing, malformed, wrongStory, { success: false }, null]) {
    globalThis.fetch = async () => respond(body)
    await assert.rejects(getStoryStatistics(12701), { message: 'Unable to load story statistics.' })
  }
  globalThis.fetch = async () => respond(active, 403)
  await assert.rejects(getStoryStatistics(12701), { message: 'Unable to load story statistics.' })
  globalThis.fetch = async () => { throw new TypeError('Network failure') }
  await assert.rejects(getStoryStatistics(12701), { message: 'Unable to load story statistics.' })
})

test('chapter details reject wrong chapter or story identifiers', async () => {
  for (const body of [
    { success: true, storyId: 12702, chapter, statistics: metrics },
    { success: true, storyId: 12701, chapter: { ...chapter, chapterId: 127012 }, statistics: metrics },
  ]) {
    globalThis.fetch = async () => respond(body)
    await assert.rejects(getChapterStatistics(12701, 127011), { message: 'Unable to load chapter statistics.' })
  }
})

test('visit retries preserve exact JSON and event ID; client rejections are not retried', async () => {
  const requests = []
  const visit = { storyId: 12701, chapterId: 127011, entryType: 'story', eventId: '12700000-0000-4000-8000-000000000001' }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, ...options })
    return requests.length === 1 ? respond({}, 503) : respond({ success: true, recorded: false })
  }
  assert.equal(await recordReadingVisit(visit), true)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].body, requests[1].body)
  assert.deepEqual(JSON.parse(requests[0].body), visit)
  assert.equal(requests[0].url, 'backend/RecordReadingVisit.php')
  assert.equal(requests[0].method, 'POST')
  assert.equal(requests[0].credentials, 'include')
  assert.equal(requests[0].headers['Content-Type'], 'application/json')
  let calls = 0
  globalThis.fetch = async () => { calls += 1; return respond({ success: false }, 409) }
  assert.equal(await recordReadingVisit(visit), false)
  assert.equal(calls, 1)
})

test('reader rerenders do not duplicate visits; switches and reloads get new UUIDs', async () => {
  const visits = []
  const send = async visit => { visits.push(visit); return true }
  const tracker = createReadingVisitTracker(send)
  const first = tracker.enter('12701', 127011)
  assert.equal(tracker.enter('12701', 127011), first)
  await first
  await tracker.enter('12701', 127012)
  await tracker.enter('12701', 127011)
  await createReadingVisitTracker(send).enter('12701', 127011)
  assert.deepEqual(visits.map(visit => visit.entryType), ['story', 'chapter', 'chapter', 'story'])
  assert.equal(new Set(visits.map(visit => visit.eventId)).size, 4)
  for (const visit of visits) assert.match(visit.eventId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
})
