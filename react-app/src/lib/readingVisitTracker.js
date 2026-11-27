import { recordReadingVisit } from './statisticsRepository.js'

function eventId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

// One tracker per mounted reader; a reload creates a new story-entry event.
export function createReadingVisitTracker(send = recordReadingVisit) {
  let previous = null
  return {
    enter(storyId, chapterId) {
      if (previous?.storyId === storyId && previous.chapterId === chapterId) return previous.promise
      const promise = send({
        storyId: Number(storyId), chapterId: Number(chapterId), eventId: eventId(),
        entryType: previous?.storyId === storyId ? 'chapter' : 'story',
      })
      previous = { storyId, chapterId, promise }
      return promise
    },
    get promise() { return previous?.promise },
  }
}
