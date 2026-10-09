// Available genre choices for the current single-genre story editor and search.
export const requiredTagOptions = [
  { id: 'comedy', name: 'Comedy' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'historical_fiction', name: 'Historical Fiction' },
  { id: 'horror', name: 'Horror' },
  { id: 'literary_fiction', name: 'Literary Fiction' },
  { id: 'mystery', name: 'Mystery' },
  { id: 'romance', name: 'Romance' },
  { id: 'sci_fi', name: 'Science Fiction' },
  { id: 'thriller', name: 'Thriller' },
]

export function tagName(tagId) {
  return requiredTagOptions.find((option) => option.id === tagId)?.name ?? tagId
}
