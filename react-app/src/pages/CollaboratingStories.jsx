import {useEffect, useState} from 'react';
import {useNavigate} from 'react-router-dom';
export default function CollaboratingStories() {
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
        if (!response.ok || !data?.success) throw new Error(data?.error || 'Unable to retrieve collaborating stories');
        if (!Array.isArray(data.stories) || data.stories.some(s => !s.storyId || typeof s.storyTitle !== 'string'))
          throw new Error('Invalid collaborating stories response');
        if (!cancelled) setStories([...new Map(data.stories.map(s => [s.storyId,s])).values()]);
      } catch(e) { if (!cancelled) setError(e.message); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => {cancelled=true;};
  }, []);
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Collaborating Stories</h2>
    {loading && <p>Loading collaborating stories…</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && !stories.length && <p>No stories have been shared with you yet.</p>}
    <div className="grid md:grid-cols-2 gap-4">{stories.map(s => <article key={s.storyId} className="rounded-2xl border border-border bg-card p-5 space-y-2">
      <h3 className="font-semibold">{s.storyTitle}</h3>
      <p>by {s.creatorUsername}</p>
      <p>{Array.isArray(s.genres) ? s.genres.join(', ') : s.genre}</p>
      <p>{s.status === 'published' ? 'Published' : 'Draft'}</p>
      <button onClick={() => navigate('/editor?storyId=' + encodeURIComponent(s.storyId))}>Open story</button>
    </article>)}</div>
  </section>;
}

