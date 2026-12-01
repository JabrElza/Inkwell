import {useEffect, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import { useTranslation } from 'react-i18next'
import { genreLabel, storyGenres } from '../lib/tagRepository.js'
export default function CollaboratingStories() {
  const { t } = useTranslation()
  const navigate = useNavigate();
  const [stories, setStories] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('backend/GetCollaboratingStories.php', {credentials:'include'});
        const data = await response.json();
        if (!response.ok || !data?.success) throw new Error(data?.error || t('collaboratingStories.loadError'));
        if (!Array.isArray(data.stories) || data.stories.some(s => !s.storyId || typeof s.storyTitle !== 'string'))
          throw new Error(t('collaboratingStories.invalidResponse'));
        if (!cancelled) {
          setStories([...new Map(data.stories.map(s => [s.storyId,s])).values()]);
          setError('');
        }
      } catch(e) { if (!cancelled) setError(e.message); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => {cancelled=true;};
  }, [t]);
  return (
    <section className="space-y-3" style={{ color: 'var(--foreground)' }}>
      <h2 className="text-lg font-semibold" style={{ fontFamily: 'Fraunces, serif' }}>{t('collaboratingStories.collaboratingStories')}</h2>
      {loading && <p className="rounded-2xl p-5 text-sm"
        style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>{t('collaboratingStories.loadingCollaboratingStories')}</p>}
      {error && <p role="alert" className="rounded-2xl p-5 text-sm"
        style={{ background: 'var(--card)', border: '1px solid var(--danger)', color: 'var(--danger)' }}>{error}</p>}
      {!loading && !error && !stories.length && <p className="rounded-2xl p-5 text-sm"
        style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>{t('collaboratingStories.noStoriesHaveBeenSharedWithYouYet')}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{stories.map(story => (
        <article key={story.storyId} className="rounded-2xl p-5 flex flex-col gap-4"
          style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold" style={{ fontFamily: 'Fraunces, serif' }}>{story.storyTitle}</h3>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('collaboratingStories.by')}{' '}{story.creatorUsername}</p>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                {storyGenres(story).map(genre => genreLabel(genre, t)).join(', ')}
              </p>
            </div>
            <span className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
              style={{ background: story.status === 'published' ? '#DCFCE7' : 'var(--surface-yellow)', color: story.status === 'published' ? '#166534' : 'var(--foreground)' }}>
              {t(story.status === 'published' ? 'common.published' : 'common.draft')}
            </span>
          </div>
          <button type="button" onClick={() => navigate('/editor?storyId=' + encodeURIComponent(story.storyId))}
            className="mt-auto w-full rounded-xl px-3 py-2 text-sm font-semibold transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>{t('collaboratingStories.openStory')}</button>
        </article>
      ))}</div>
    </section>
  );
}
