import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next'

async function api(url, body, t) {
  const response = await fetch(url, {
    credentials: 'include',
    ...(body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.error || t('collaborationPanel.manageError'));
  return data;
}
const validUsers = users => Array.isArray(users) && users.every(u =>
  typeof u.username === 'string' && typeof u.userUuid === 'string');

export default function CollaborationPanel({storyId}) {
  const { t } = useTranslation()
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
    api('backend/GetStoryCollaborators.php?storyId=' + encodeURIComponent(storyId), undefined, t)
      .then(data => {
        if (!validUsers(data.collaborators)) throw new Error(t('collaborationPanel.invalidCollaborators'));
        if (!cancelled) { setCollaborators(data.collaborators); setLoaded(true); }
      }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [storyId, t]);
  useEffect(() => {
    let cancelled = false;
    setUsers([]);
    if (!query.trim() || selectedUser) { setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(() => {
      api('backend/SearchCollaborationUsers.php?query=' + encodeURIComponent(query.trim()), undefined, t)
        .then(data => {
          if (!validUsers(data.users)) throw new Error(t('collaborationPanel.invalidUsers'));
          if (!cancelled) setUsers(data.users);
        }).catch(e => { if (!cancelled) setError(e.message); })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, selectedUser, t]);
  async function change(user, remove) {
    if (busy || !loaded) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api('backend/' + (remove ? 'RemoveStoryCollaborator.php' : 'AddStoryCollaborator.php'),
        {storyId:Number(storyId), userUuid:user.userUuid}, t);
      setCollaborators(previous => remove ? previous.filter(u => u.userUuid !== user.userUuid)
        : [...previous.filter(u => u.userUuid !== user.userUuid), user]);
      setQuery(''); setUsers([]); setSelectedUser(null);
      setNotice(t(remove ? 'collaborationPanel.removed' : 'collaborationPanel.added'));
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function selectUser(user) {
    setSelectedUser(user);
    setQuery(user.username);
    setUsers([]);
    setSearching(false);
    setNotice('');
  }

  return (
    <section className="rounded-2xl p-4 space-y-3"
      style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
      <h2 className="text-xs font-semibold" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.collaborators')}</h2>
      {error && <p role="alert" className="rounded-xl px-3 py-2 text-xs"
        style={{ background: 'var(--background)', border: '1px solid var(--danger)', color: 'var(--danger)' }}>{error}</p>}
      {notice && <p role="status" className="rounded-xl px-3 py-2 text-xs"
        style={{ background: 'var(--success-bg, var(--background))', border: '1px solid var(--success)', color: 'var(--foreground)' }}>{notice}</p>}
      {!loaded && !error && <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.loadingCollaborators')}</p>}
      {loaded && collaborators.length === 0 && <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.noCollaboratorsYet')}</p>}
      <ul className="space-y-2">{collaborators.map(user => (
        <li key={user.userUuid} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
          style={{ background: 'var(--background)', border: '1px solid var(--border)' }}>
          <span className="min-w-0 break-words text-xs font-medium">{user.username}</span>
          <button type="button" disabled={busy} onClick={() => change(user, true)}
            aria-label={t('collaborationPanel.removeCollaborator', { username: user.username })}
            className="shrink-0 rounded-xl px-3 py-2 text-xs font-medium transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>{t('collaborationPanel.remove')}</button>
        </li>
      ))}</ul>
      <div className="space-y-2">
        <label className="block text-xs font-semibold">{t('collaborationPanel.lookUpAnAuthor')}<input type="text" autoComplete="off" placeholder={t('collaborationPanel.searchByUsername')}
            className="mt-2 block w-full rounded-xl px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
            style={{ background: 'var(--background)', border: '2px solid var(--border)', color: 'var(--foreground)', outlineColor: 'var(--primary)' }}
            value={query} maxLength={100} disabled={!loaded || busy}
            onChange={event => {
              setQuery(event.target.value); setSelectedUser(null); setUsers([]); setError(''); setNotice('');
            }} />
        </label>
        {searching && <p role="status" className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.searching')}</p>}
        {!searching && !selectedUser && query.trim() && users.length === 0 && !error &&
          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.noAuthorsFound')}</p>}
        {!selectedUser && users.length > 0 && (
          <ul aria-label={t('collaborationPanel.authorSuggestions')} className="max-h-48 overflow-y-auto rounded-xl shadow-sm"
            style={{ background: 'var(--background)', border: '2px solid var(--border)' }}>
            {users.map(user => {
              const alreadyAdded = collaborators.some(u => u.userUuid === user.userUuid);
              return (
                <li key={user.userUuid}>
                  <button type="button" disabled={busy || alreadyAdded}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ color: 'var(--foreground)', borderBottom: '1px solid var(--border)' }}
                    onClick={() => selectUser(user)}>
                    <span className="min-w-0 break-words font-medium">{user.username}</span>
                    {alreadyAdded && <span className="shrink-0" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.added')}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {selectedUser && <p role="status" className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('collaborationPanel.selected')}<span className="font-semibold" style={{ color: 'var(--foreground)' }}>{selectedUser.username}</span>
        </p>}
      </div>
      <button type="button" disabled={!loaded || busy || !selectedUser ||
        collaborators.some(u => u.userUuid === selectedUser?.userUuid)}
        onClick={() => change(selectedUser, false)}
        className="w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>{t('collaborationPanel.addCollaborator')}</button>
    </section>
  );
}
