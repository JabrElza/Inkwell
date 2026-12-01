import CollaboratingStories from './CollaboratingStories.jsx';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { genreLabel, storyGenres } from '../lib/tagRepository.js';
import { useTranslation } from 'react-i18next'

function StoryStatus({ status }) {
  const { t } = useTranslation();
  const isPublished = status === 'published';

  return (
    <span
      className="rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
      style={{
        background: isPublished ? '#DCFCE7' : 'var(--surface-yellow)',
        color: isPublished ? '#166534' : 'var(--foreground)',
      }}
    >
      {t(isPublished ? 'common.published' : 'common.draft')}
    </span>
  );
}

export default function MyStories() {
  const { t } = useTranslation()
  const navigate = useNavigate();
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadStories() {
      try {
        const response = await fetch('backend/GetMyStories.php', {
          method: 'GET',
          credentials: 'include',
        });
        const data = await response.json().catch(() => null);

        if (!response.ok || !data?.success) {
          throw new Error(data?.error || t('myStories.loadError'));
        }

        if (!cancelled) setStories(data.stories ?? []);
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : t('myStories.loadError')
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadStories();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const openStory = storyId => {
    navigate(`/editor?storyId=${encodeURIComponent(storyId)}`);
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--background)' }}>
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1
              className="text-2xl font-semibold"
              style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
            >{t('myStories.myStories')}</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted-foreground)' }}>{t('myStories.continueWritingASavedStoryOrBeginA')}</p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/editor')}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90"
            style={{
              background: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >{t('myStories.newStory')}</button>
        </div>

        <CollaboratingStories />
        <h2 className="text-lg font-semibold">{t('myStories.ownedStories')}</h2>
        {loading && (
          <div
            className="rounded-2xl p-5 text-sm"
            style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
          >{t('myStories.loadingYourStories')}</div>
        )}

        {!loading && error && (
          <div
            className="rounded-2xl p-5 text-sm"
            style={{ background: 'var(--card)', border: '1px solid #ef4444', color: '#ef4444' }}
          >
            {error}
          </div>
        )}

        {!loading && !error && stories.length === 0 && (
          <div
            className="rounded-2xl p-8 text-center"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <h2 className="text-base font-semibold" style={{ color: 'var(--foreground)' }}>{t('myStories.noStoriesYet')}</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted-foreground)' }}>{t('myStories.startANewStoryAndItWillAppear')}</p>
            <button
              type="button"
              onClick={() => navigate('/editor')}
              className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >{t('myStories.createYourFirstStory')}</button>
          </div>
        )}

        {!loading && !error && stories.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {stories.map(story => (
              <article
                key={story.storyId}
                className="rounded-2xl p-5 space-y-4"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2
                      className="truncate text-lg font-semibold"
                      style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}
                    >
                      {story.storyTitle}
                    </h2>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                      {storyGenres(story).map(genre => genreLabel(genre, t)).join(', ')}
                    </p>
                  </div>
                  <StoryStatus status={story.status} />
                </div>

                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  {t('storyFeedPage.chapterCount', { count: story.chapterCount })}
                  {story.status === 'published' && (
                    <> · {t('myStories.publishedCount', { count: story.publishedChapterCount })}</>
                  )}
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => openStory(story.storyId)}
                    className="min-h-11 flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
                    style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                  >
                    {t(story.status === 'draft' ? 'myStories.continueWriting' : 'myStories.openStory')}
                  </button>
                  {story.status === 'published' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/story/${encodeURIComponent(story.storyId)}`)}
                      className="min-h-11 flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
                      style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                    >{t('myStories.viewPublicStory')}</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

