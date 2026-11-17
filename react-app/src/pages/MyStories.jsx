import CollaboratingStories from './CollaboratingStories.jsx';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { storyGenres } from '../lib/tagRepository.js';

function StoryStatus({ status }) {
  const isPublished = status === 'published';

  return (
    <span
      className="rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
      style={{
        background: isPublished ? '#DCFCE7' : 'var(--surface-yellow)',
        color: isPublished ? '#166534' : 'var(--foreground)',
      }}
    >
      {isPublished ? 'Published' : 'Draft'}
    </span>
  );
}

export default function MyStories() {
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
          throw new Error(data?.error || 'Unable to load your stories.');
        }

        if (!cancelled) setStories(data.stories ?? []);
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load your stories.'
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
  }, []);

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
            >
              My Stories
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted-foreground)' }}>
              Continue writing a saved story or begin a new one.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/editor')}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90"
            style={{
              background: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            + New Story
          </button>
        </div>

        <CollaboratingStories />
        <h2 className="text-lg font-semibold">Owned Stories</h2>
        {loading && (
          <div
            className="rounded-2xl p-5 text-sm"
            style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
          >
            Loading your stories…
          </div>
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
            <h2 className="text-base font-semibold" style={{ color: 'var(--foreground)' }}>
              No stories yet
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted-foreground)' }}>
              Start a new story and it will appear here after its first save.
            </p>
            <button
              type="button"
              onClick={() => navigate('/editor')}
              className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              Create your first story
            </button>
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
                      {storyGenres(story).join(', ')}
                    </p>
                  </div>
                  <StoryStatus status={story.status} />
                </div>

                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                  {story.chapterCount} {story.chapterCount === 1 ? 'chapter' : 'chapters'}
                  {story.status === 'published' && (
                    <> · {story.publishedChapterCount} published</>
                  )}
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => openStory(story.storyId)}
                    className="min-h-11 flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
                    style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                  >
                    {story.status === 'draft' ? 'Continue writing' : 'Open story'}
                  </button>
                  {story.status === 'published' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/story/${encodeURIComponent(story.storyId)}`)}
                      className="min-h-11 flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
                      style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                    >
                      View public story
                    </button>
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

