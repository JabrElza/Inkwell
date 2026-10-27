import { useEffect, useState } from 'react';

async function api(url, body) {
  const response = await fetch(url, {
    credentials: 'include',
    ...(body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.error || 'Unable to manage collaborators');
  return data;
}
const validUsers = users => Array.isArray(users) && users.every(u =>
  typeof u.username === 'string' && typeof u.userUuid === 'string');

export default function CollaborationPanel({storyId}) {
  const [collaborators, setCollaborators] = useState([]);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let cancelled = false;
    setLoaded(false); setError('');
    api('backend/GetStoryCollaborators.php?storyId=' + encodeURIComponent(storyId))
      .then(data => {
        if (!validUsers(data.collaborators)) throw new Error('Invalid collaborator response');
        if (!cancelled) { setCollaborators(data.collaborators); setLoaded(true); }
      }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [storyId]);
  useEffect(() => {
    let cancelled = false;
    setUsers([]);
    if (!query.trim()) { setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(() => {
      api('backend/SearchCollaborationUsers.php?query=' + encodeURIComponent(query.trim()))
        .then(data => {
          if (!validUsers(data.users)) throw new Error('Invalid user search response');
          if (!cancelled) setUsers(data.users);
        }).catch(e => { if (!cancelled) setError(e.message); })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query]);
  async function change(user, remove) {
    if (busy || !loaded) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api('backend/' + (remove ? 'RemoveStoryCollaborator.php' : 'AddStoryCollaborator.php'),
        {storyId:Number(storyId), userUuid:user.userUuid});
      setCollaborators(previous => remove ? previous.filter(u => u.userUuid !== user.userUuid)
        : [...previous.filter(u => u.userUuid !== user.userUuid), user]);
      setQuery(''); setUsers([]); setSelectedUser(null);
      setNotice(remove ? 'Collaboration access removed' : 'Collaboration access added');
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Collaborators</h2>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!loaded && !error && <p>Loading collaborators…</p>}
    {loaded && collaborators.length === 0 && <p>No collaborators yet.</p>}
    <ul>{collaborators.map(user => <li key={user.userUuid} className="flex justify-between gap-2">
      <span>{user.username}</span>
      <button type="button" disabled={busy} onClick={() => change(user, true)}>Remove</button>
    </li>)}</ul>
    <label className="block">Add collaborator
      <input className="block w-full border rounded p-2" value={query} maxLength={100}
        disabled={!loaded || busy} onChange={e => {
          setQuery(e.target.value); setSelectedUser(null); setError('');
        }} />
    </label>
    {searching && <p>Searching…</p>}
    {!searching && query.trim() && users.length === 0 && <p>No authors found.</p>}
    <ul aria-label="Author suggestions">{users.map(user => <li key={user.userUuid}>
      <button type="button" disabled={busy || collaborators.some(u => u.userUuid === user.userUuid)}
        aria-pressed={selectedUser?.userUuid === user.userUuid}
        onClick={() => setSelectedUser(user)}>{user.username}</button>
    </li>)}</ul>
    <button type="button" disabled={!loaded || busy || !selectedUser ||
      collaborators.some(u => u.userUuid === selectedUser?.userUuid)}
      onClick={() => change(selectedUser, false)}>Add collaborator</button>
  </section>;
}

