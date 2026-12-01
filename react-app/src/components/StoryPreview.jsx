import { useEffect, useState } from 'react'
import { getChapter, getTableOfContents } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { genreLabel, storyGenres } from '../lib/tagRepository.js'
import { useTranslation } from 'react-i18next'

const desktopQuery = '(min-width: 1024px)'
const previewLength = 400

function previewText(body) {
  const text = String(body ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (text.length <= previewLength) return text
  return `${text.slice(0, previewLength).trimEnd()}...`
}

export default function StoryPreview({ story }) {
  const { t } = useTranslation()
  const [wide, setWide] = useState(() => window.matchMedia(desktopQuery).matches)
  const [loaded, setLoaded] = useState({ storyId: null, status: 'loading', text: '' })
  const storyId = story?.storyId

  useEffect(() => {
    const query = window.matchMedia(desktopQuery)
    const handleChange = (event) => setWide(event.matches)
    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    if (!wide || storyId == null) return
    let active = true
    const save = (status, text = '') => {
      if (active) setLoaded({ storyId, status, text })
    }

    getTableOfContents(storyId)
      .then((chapters) => {
        if (!chapters || chapters.length === 0) return save('none')
        return getChapter(chapters[0].chapterId).then((chapter) => {
          const text = chapter ? previewText(chapter.chapterBody) : ''
          save(text ? 'ready' : 'none', text)
        })
      })
      .catch(() => save('error'))

    return () => { active = false }
  }, [wide, storyId])

  if (!wide || !story) return null

  const current = loaded.storyId === storyId ? loaded : { status: 'loading', text: '' }

  return (
    <aside className="sticky top-24 w-96 flex-none self-start rounded-2xl border border-border bg-card p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('storyPreview.storyPreview')}</h2>
      <div className="mt-4 flex gap-4">
        <img
          src={story.coverUrl || placeholderCover}
          alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
          className="h-36 w-24 flex-none rounded-md object-cover"
        />
        <div className="min-w-0">
          <h3 className="break-words [overflow-wrap:anywhere] text-xl leading-tight">{story.storyTitle}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t('collaboratingStories.by')}{' '}{story.author || t('common.unknownAuthor')}</p>
          <div className="mt-2 flex flex-wrap gap-1">{storyGenres(story).map((genre) => (
            <span key={genre} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">{genreLabel(genre, t)}</span>
          ))}</div>
        </div>
      </div>
      {story.description?.trim() && <p className="mt-4 text-sm text-muted-foreground">{story.description.trim()}</p>}
      <h3 className="mt-5 text-sm font-semibold">{t('storyPreview.firstLinesOfChapter1')}</h3>
      {current.status === 'loading' && <p className="mt-2 text-sm text-muted-foreground" role="status">{t('storyPreview.loadingPreview')}</p>}
      {current.status === 'error' && <p className="mt-2 text-sm text-destructive" role="alert">{t('storyPreview.thePreviewCouldNotBeLoaded')}</p>}
      {current.status === 'none' && <p className="mt-2 text-sm text-muted-foreground">{t('storyPreview.noChapterTextIsAvailableYet')}</p>}
      {current.status === 'ready' && <p className="mt-2 text-sm text-muted-foreground">{current.text}</p>}
    </aside>
  )
}
