// Available genre choices for the story editor and search.
export const requiredTagOptions = [
  { id: 'action_adventure', name: 'Action & Adventure' },
  { id: 'comedy', name: 'Comedy' },
  { id: 'drama', name: 'Drama' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'fiction', name: 'Fiction' },
  { id: 'fanfiction', name: 'Fanfiction' },
  { id: 'historical_fiction', name: 'Historical Fiction' },
  { id: 'horror', name: 'Horror' },
  { id: 'literary_fiction', name: 'Literary Fiction' },
  { id: 'mystery', name: 'Mystery' },
  { id: 'romance', name: 'Romance' },
  { id: 'sci_fi', name: 'Science Fiction' },
  { id: 'thriller', name: 'Thriller' },
  { id: 'young_adult', name: 'Young Adult' },
].sort((a, b) => a.name.localeCompare(b.name))

export function storyGenres(story) {
  return Array.isArray(story.genres) ? story.genres : (story.genre ? [story.genre] : [])
}

export function tagName(tagId) {
  return requiredTagOptions.find((option) => option.id === tagId)?.name ?? tagId
}
