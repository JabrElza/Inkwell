// Available genre choices for the story editor and search.
export const requiredTagOptions = [
  { id: 'action_adventure', name: 'Action & Adventure' },
  { id: 'biography', name: 'Biography' },
  { id: 'comedy', name: 'Comedy' },
  { id: 'contemporary', name: 'Contemporary' },
  { id: 'drama', name: 'Drama' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'fiction', name: 'Fiction' },
  { id: 'graphic_novel', name: 'Graphic Novel' },
  { id: 'fanfiction', name: 'Fanfiction' },
  { id: 'historical_fiction', name: 'Historical Fiction' },
  { id: 'horror', name: 'Horror' },
  { id: 'literary_fiction', name: 'Literary Fiction' },
  { id: 'memoir', name: 'Memoir' },
  { id: 'mystery', name: 'Mystery' },
  { id: 'nonfiction', name: 'Nonfiction' },
  { id: 'other', name: 'Other' },
  { id: 'poetry', name: 'Poetry' },
  { id: 'romance', name: 'Romance' },
  { id: 'sci_fi', name: 'Science Fiction' },
  { id: 'suspense', name: 'Suspense' },
  { id: 'thriller', name: 'Thriller' },
  { id: 'young_adult', name: 'Young Adult' },
].sort((a, b) => a.name.localeCompare(b.name))

export function storyGenres(story) {
  return Array.isArray(story.genres) && story.genres.length > 0
    ? story.genres
    : (story.genre ? [story.genre] : [])
}

export function tagName(tagId) {
  return requiredTagOptions.find((option) => option.id === tagId)?.name ?? tagId
}

export function genreLabel(genre, translate) {
  const option = requiredTagOptions.find(({ id, name }) => id === genre || name === genre)
  if (!option) return genre
  return translate(`genres.${option.id}`, { defaultValue: option.name })
}

export function localizedGenreOptions(translate) {
  return requiredTagOptions
    .map((option) => ({ ...option, label: genreLabel(option.id, translate) }))
    .sort((a, b) => a.label.localeCompare(b.label))
}
