// Available genre choices for the current single-genre story editor and search.
export const requiredTagOptions = [
  { id: 'action_adventure', name: 'Action & Adventure' },
  { id: 'comedy', name: 'Comedy' },
  { id: 'drama', name: 'Drama' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'historical_fiction', name: 'Historical Fiction' },
  { id: 'horror', name: 'Horror' },
  { id: 'literary_fiction', name: 'Literary Fiction' },
  { id: 'mystery', name: 'Mystery' },
  { id: 'romance', name: 'Romance' },
  { id: 'sci_fi', name: 'Science Fiction' },
  { id: 'thriller', name: 'Thriller' },
  { id: 'young_adult', name: 'Young Adult' },
  { id: 'fanfiction', name: 'Fanfiction' },
]

export function tagName(tagId) {
  return requiredTagOptions.find((option) => option.id === tagId)?.name ?? tagId
}
