import storyCover from '../assets/story-cover.svg'
import pendingCover from '../assets/story-cover-pending.svg'
import placeholderCover from '../assets/story-cover-placeholder.svg'

// Feed previews remain sample data until the Feed has a listing endpoint.
const stories = [
  {
    storyId: 1,
    storyTitle: 'The Greatest Story You Have Ever Told',
    author: 'Sprint1Tester1',
    description: 'No description available.',
    genre: 'Uncategorized',
    rating: null,
    coverUrl: storyCover,
  },
  {
    storyId: 2,
    storyTitle: 'The Hollow Crown',
    author: 'Sprint2Tester',
    description: 'No description available.',
    genre: 'Uncategorized',
    rating: null,
    coverUrl: placeholderCover,
  },
  {
    storyId: 3,
    storyTitle: 'Meridian',
    author: 'Sprint2Tester',
    description: 'No description available.',
    genre: 'Uncategorized',
    rating: null,
    coverUrl: pendingCover,
  },
]

export async function listFeedStories() {
  return stories
}

async function fetchPublishedResource(endpoint, parameter, id, field) {
  const query = new URLSearchParams({ [parameter]: String(id) })
  const response = await fetch(`backend/${endpoint}.php?${query}`, {
    credentials: 'include',
  })
  const data = await response.json()

  if ((response.status === 400 || response.status === 404) && data.success === false) {
    return null
  }

  if (!response.ok || data.success !== true || !data[field]) {
    throw new Error(data.error || `Unable to load ${field}`)
  }

  return data[field]
}

export async function getStory(storyId) {
  return fetchPublishedResource('GetStory', 'storyId', storyId, 'story')
}

export async function getChapter(chapterId) {
  return fetchPublishedResource('GetChapter', 'chapterId', chapterId, 'chapter')
}
