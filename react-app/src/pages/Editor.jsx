import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getEditorChapters } from '../lib/storyRepository.js';

const GENRES = [
  'Fantasy',
  'Sci-Fi',
  'Romance',
  'Mystery',
  'Thriller',
  'Historical Fiction',
  'Literary Fiction',
];

const COLLABORATORS = [
  {
    id: 1,
    name: 'Delphine Noir',
    handle: '@delphine_noir',
    avatar: 'D',
    color: '#E5CCF5',
    active: true,
  },
  {
    id: 2,
    name: 'Tom Claverhouse',
    handle: '@tomclaverhouse',
    avatar: 'T',
    color: '#F7FFDD',
    active: false,
  },
];

const SUGGESTIONS = [
  {
    id: 1,
    user: '@delphine_noir',
    avatar: 'D',
    color: '#E5CCF5',
    text: 'Consider slowing down the pacing here — the reader needs a moment to breathe after the revelation.',
    resolved: false,
    time: '20 min ago',
  },
  {
    id: 2,
    user: '@delphine_noir',
    avatar: 'D',
    color: '#E5CCF5',
    text: 'Love the "recycled grief" phrase — very atmospheric.',
    resolved: true,
    time: '1 hr ago',
  },
];



export default function Editor() {
  const [searchParams] = useSearchParams();
  const storyId = searchParams.get('storyId');

  const [title, setTitle] = useState('The Hollow Crown');
  const [description, setDescription] = useState(
    'A dethroned queen, a false king, and a war fought entirely in whispers.'
  );
  const [genre, setGenre] = useState('Fantasy');
  const [chapters, setChapters] = useState([]);
  const [activeChapter, setActiveChapter] = useState(null);
  const [chaptersLoading, setChaptersLoading] = useState(true);
  const [chaptersError, setChaptersError] = useState('');
  const [saveStatus, setSaveStatus] = useState('unsaved');
  const [saveError, setSaveError] = useState('');
  const [suggestions, setSuggestions] = useState(SUGGESTIONS);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteHandle, setInviteHandle] = useState('');
  const [newSuggestion, setNewSuggestion] = useState('');
  const [showSuggestionBox, setShowSuggestionBox] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const editorRef = useRef(null);

  useEffect(() => {
  let cancelled = false;

  async function loadChapters() {
    if (!storyId) {
      setChapters([]);
      setActiveChapter(null);
      setChaptersLoading(false);
      setChaptersError('Open the editor with a story ID.');
      return;
    }

    setChaptersLoading(true);
    setChaptersError('');

    try {
      const loadedChapters = await getEditorChapters(storyId);

      if (cancelled) return;

      const formattedChapters = loadedChapters.map(chapter => ({
        id: chapter.chapterId,
        chapterNum: chapter.chapterNum,
        title: chapter.chapterTitle,
        content: chapter.chapterBody ?? '',
        status: chapter.status,
        isTemporary: false,
      }));

      setChapters(formattedChapters);

      setActiveChapter(
        formattedChapters.length > 0
          ? formattedChapters[0].id
          : null
      );
    } catch (error) {
      if (cancelled) return;

      console.error('Load chapters error:', error);

      setChapters([]);
      setActiveChapter(null);
      setChaptersError(
        error instanceof Error
          ? error.message
          : 'Unable to load chapters.'
      );
    } finally {
      if (!cancelled) {
        setChaptersLoading(false);
      }
    }
  }

  loadChapters();

  return () => {
    cancelled = true;
  };
}, [storyId]);

  const chapter = chapters.find(c => c.id === activeChapter);

  useEffect(() => {
    if (!showPreview && editorRef.current) {
      editorRef.current.innerHTML = chapter?.content ?? '';
    }
  }, [activeChapter, showPreview]);

  const updateContent = text => {
    setChapters(prev =>
      prev.map(c =>
        c.id === activeChapter
          ? { ...c, content: text }
          : c
      )
    );

    setSaveStatus('unsaved');
    setSaveError('');
  };

  const updateChapterTitle = newTitle => {
    setChapters(prev =>
      prev.map(c =>
        c.id === activeChapter
          ? { ...c, title: newTitle }
          : c
      )
    );

    setSaveStatus('unsaved');
    setSaveError('');
  };

  const addChapter = () => {
  const highestChapterNumber = chapters.reduce(
    (highest, current) =>
      Math.max(highest, current.chapterNum ?? 0),
    0
  );

  const nextChapterNumber = highestChapterNumber + 1;

  const temporaryId = `new-${Date.now()}`;

  const newChapter = {
    id: temporaryId,
    chapterNum: nextChapterNumber,
    title: `Chapter ${nextChapterNumber}`,
    content: '',
    status: 'draft',
    isTemporary: true,
  };

  setChapters(prev => [...prev, newChapter]);
  setActiveChapter(temporaryId);
  setSaveStatus('unsaved');
  setSaveError('');
};

  const getPlainText = html => {
    const temp = document.createElement('div');
    temp.innerHTML = html || '';
    return temp.textContent || '';
  };

  const saveStory = async status => {
    if (saveStatus === 'saving') return;

    const currentChapter = chapters.find(c => c.id === activeChapter);

    const storyTitle = title.trim();
    const chapterTitle = currentChapter?.title?.trim() ?? '';
    const chapterBody = currentChapter?.content ?? '';

    if (!storyTitle) {
      setSaveError('Story title is required.');
      return;
    }

    if (!getPlainText(chapterBody).trim()) {
      setSaveError('Chapter content is required.');
      return;
    }

    setSaveStatus('saving');
    setSaveError('');

    try {
      const response = await fetch('backend/CreateStory.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          storyTitle,
          genre,
          storyStatus: status,
          chapterTitle,
          chapterBody,
          chapterStatus: status,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'Unable to save story.');
      }

      setSaveStatus('saved');

      window.alert(
        status === 'published'
          ? 'Story published successfully.'
          : 'Draft saved successfully.'
      );

      // CreateStory.php only INSERTs a new story.
      // Leave the editor so another click cannot create a duplicate.
      window.location.assign('/CSE442/2026-Fall/cse-442e/#/home');
    } catch (error) {
      console.error('Save story error:', error);

      setSaveStatus('unsaved');
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Unable to save story.'
      );
    }
  };

  const normalizeEditorHtml = editor => {
    if (!editor) return;

    editor.querySelectorAll('p').forEach(paragraph => {
      const children = Array.from(paragraph.children);

      children.forEach(child => {
        if (child.tagName === 'UL' || child.tagName === 'OL') {
          paragraph.parentNode.insertBefore(child, paragraph);

          if (paragraph.textContent.trim() === '') {
            paragraph.remove();
          }
        }
      });
    });
  };

  const syncEditorContent = () => {
    const editor = editorRef.current;
    if (!editor) return;

    normalizeEditorHtml(editor);
    updateContent(editor.innerHTML);
  };

  const applyFormat = (command, value = null) => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    document.execCommand(command, false, value);
    syncEditorContent();
  };

  const toggleBlockFormat = tagName => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();

    const currentBlock = document.queryCommandValue('formatBlock')
      .replace(/[<>]/g, '')
      .toLowerCase();

    if (currentBlock === tagName.toLowerCase()) {
      document.execCommand('formatBlock', false, 'p');
    } else {
      document.execCommand('formatBlock', false, tagName);
    }

    syncEditorContent();
  };

  return (
    <div
      className="min-h-screen pb-20 md:pb-8"
      style={{ background: 'var(--background)' }}
    >
      <div className="max-w-5xl mx-auto px-4 py-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h1
            className="text-xl font-semibold"
            style={{
              fontFamily: 'Fraunces, serif',
              color: 'var(--foreground)',
            }}
          >
            Story Editor
          </h1>

          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="flex items-center gap-1.5 text-xs"
              style={{ color: 'var(--muted-foreground)' }}
            >
              {saveStatus === 'saved' && (
                <>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Saved
                </>
              )}

              {saveStatus === 'saving' && 'Saving…'}
              {saveStatus === 'unsaved' && 'Unsaved changes'}
            </span>

            <button
              onClick={() => setShowPreview(p => !p)}
              className="px-3 py-2 rounded-xl text-xs font-medium transition-all"
              style={{
                background: 'var(--card)',
                color: 'var(--foreground)',
                border: '1px solid var(--border)',
              }}
            >
              {showPreview ? 'Edit' : 'Preview'}
            </button>

            <button
              onClick={() => saveStory('draft')}
              disabled={saveStatus === 'saving'}
              className="px-3 py-2 rounded-xl text-xs font-medium transition-all disabled:opacity-50"
              style={{
                background: 'var(--card)',
                color: 'var(--foreground)',
                border: '1px solid var(--border)',
              }}
            >
              {saveStatus === 'saving' ? 'Saving…' : 'Save Draft'}
            </button>

            <button
              onClick={() => saveStory('published')}
              disabled={saveStatus === 'saving'}
              className="px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-90 disabled:opacity-50"
              style={{
                background: 'var(--primary)',
                color: 'var(--primary-foreground)',
              }}
            >
              {saveStatus === 'saving' ? 'Saving…' : 'Publish'}
            </button>
          </div>
        </div>

        {saveError && (
          <div
            className="rounded-xl px-4 py-3 text-sm"
            style={{
              background: 'var(--card)',
              border: '1px solid #ef4444',
              color: '#ef4444',
            }}
          >
            {saveError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-1 space-y-4">
            <div
              className="rounded-2xl p-4 space-y-3"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
              }}
            >
              <p
                className="text-xs font-semibold"
                style={{ color: 'var(--muted-foreground)' }}
              >
                Story Details
              </p>

              <input
                type="text"
                value={title}
                onChange={e => {
                  setTitle(e.target.value);
                  setSaveStatus('unsaved');
                  setSaveError('');
                }}
                placeholder="Story title"
                className="w-full px-3 py-2 rounded-xl text-sm outline-none font-medium"
                style={{
                  background: 'var(--background)',
                  border: '1px solid var(--border)',
                  color: 'var(--foreground)',
                }}
              />

              <textarea
                value={description}
                onChange={e => {
                  setDescription(e.target.value);
                  setSaveStatus('unsaved');
                  setSaveError('');
                }}
                placeholder="Short description…"
                rows={3}
                className="w-full px-3 py-2 rounded-xl text-xs outline-none resize-none"
                style={{
                  background: 'var(--background)',
                  border: '1px solid var(--border)',
                  color: 'var(--foreground)',
                }}
              />

              <select
                value={genre}
                onChange={e => {
                  setGenre(e.target.value);
                  setSaveStatus('unsaved');
                  setSaveError('');
                }}
                className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                style={{
                  background: 'var(--background)',
                  border: '1px solid var(--border)',
                  color: 'var(--foreground)',
                }}
              >
                {GENRES.map(g => (
                  <option key={g}>{g}</option>
                ))}
              </select>

              <div
                className="rounded-xl flex flex-col items-center justify-center py-5 gap-2 cursor-pointer hover:opacity-80 transition-all"
                style={{
                  border: '2px dashed var(--border)',
                  color: 'var(--muted-foreground)',
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                <span className="text-xs">Upload cover image</span>
              </div>
            </div>

            <div
              className="rounded-2xl overflow-hidden"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
              }}
            >
              <div
                className="flex items-center justify-between px-4 py-3"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <p
                  className="text-xs font-semibold"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  Chapters
                </p>

                <button
                  type="button"
                  onClick={addChapter}
                  disabled={chaptersLoading || !storyId}
                  aria-label="Add chapter"
                  className="w-5 h-5 rounded flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    background: 'var(--primary)',
                    color: 'var(--primary-foreground)',
                  }}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  >
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </button>
              </div>
              {chaptersLoading && (
  <p
    className="px-4 py-3 text-xs"
    style={{ color: 'var(--muted-foreground)' }}
  >
    Loading chapters…
  </p>
)}

{!chaptersLoading && chaptersError && (
  <p
    className="px-4 py-3 text-xs"
    style={{ color: '#ef4444' }}
  >
    {chaptersError}
  </p>
)}

{!chaptersLoading &&
  !chaptersError &&
  chapters.length === 0 && (
    <p
      className="px-4 py-3 text-xs"
      style={{ color: 'var(--muted-foreground)' }}
    >
      No chapters yet. Click + to add Chapter 1.
    </p>
  )}


              {chapters.map(ch => (
                <button
                  key={ch.id}
                  onClick={() => setActiveChapter(ch.id)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-xs transition-all"
                  style={{
                    background:
                      ch.id === activeChapter
                        ? 'var(--surface-yellow)'
                        : 'transparent',
                    color: 'var(--foreground)',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span
                    className="w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold flex-shrink-0"
                    style={{
                      background:
                        ch.id === activeChapter
                          ? 'var(--primary)'
                          : 'var(--border)',
                      color:
                        ch.id === activeChapter
                          ? 'var(--primary-foreground)'
                          : 'var(--muted-foreground)',
                    }}
                  >
                    {ch.chapterNum}
                  </span>

                  <span className="truncate font-medium">{ch.title}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <input
              type="text"
              value={chapter?.title ?? ''}
              onChange={e => updateChapterTitle(e.target.value)}
              placeholder="Chapter title"
              className="w-full px-4 py-3 rounded-xl text-base font-semibold outline-none"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
                color: 'var(--foreground)',
                fontFamily: 'Fraunces, serif',
              }}
            />

            {!showPreview && (
              <div
                className="flex items-center gap-1 px-3 py-2 rounded-xl flex-wrap"
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                }}
              >
                {[
                  { label: 'H1', action: () => toggleBlockFormat('h1') },
                  { label: 'H2', action: () => toggleBlockFormat('h2') },
                  { label: 'B', action: () => applyFormat('bold'), bold: true },
                  {
                    label: 'I',
                    action: () => applyFormat('italic'),
                    italic: true,
                  },
                  {
                    label: 'U',
                    action: () => applyFormat('underline'),
                    underline: true,
                  },
                  {
                    label: '—',
                    action: () => applyFormat('insertHorizontalRule'),
                  },
                  {
                    label: '❝',
                    action: () => toggleBlockFormat('blockquote'),
                  },
                  {
                    label: '•',
                    action: () => applyFormat('insertUnorderedList'),
                  },
                  {
                    label: '1.',
                    action: () => applyFormat('insertOrderedList'),
                  },
                ].map(({ label, action, bold, italic, underline }) => (
                  <button
                    key={label}
                    onMouseDown={e => {
                      e.preventDefault();
                      action();
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs transition-all hover:opacity-70"
                    style={{
                      fontWeight: bold ? 700 : 400,
                      fontStyle: italic ? 'italic' : 'normal',
                      textDecoration: underline ? 'underline' : 'none',
                      color: 'var(--foreground)',
                      background: 'var(--muted)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {showPreview ? (
              <div
                className="rounded-2xl p-5 min-h-96 space-y-4"
                style={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                }}
              >
                <h2
                  className="text-lg font-semibold"
                  style={{
                    fontFamily: 'Fraunces, serif',
                    color: 'var(--foreground)',
                  }}
                >
                  {chapter?.title}
                </h2>

                {(chapter?.content ?? '').split('\n\n').map((p, i) => (
                  <p
                    key={i}
                    className="text-sm leading-relaxed"
                    style={{ color: 'var(--foreground)' }}
                  >
                    {p}
                  </p>
                ))}
              </div>
            ) : (
              <div
                key={activeChapter}
                id="editor-content"
                contentEditable
                suppressContentEditableWarning
                ref={editorRef}
                onInput={e => updateContent(e.currentTarget.innerHTML)}
                className="
                  w-full rounded-2xl p-5 text-sm outline-none min-h-96
                  [&:empty:before]:content-['Start_writing_your_chapter…']
                  [&:empty:before]:text-gray-400
                  [&_h1]:text-2xl
                  [&_h1]:font-bold
                  [&_h1]:mb-3
                  [&_h2]:text-xl
                  [&_h2]:font-semibold
                  [&_h2]:mb-2
                  [&_blockquote]:border-l-4
                  [&_blockquote]:pl-4
                  [&_blockquote]:italic
                  [&_blockquote]:my-3
                  [&_ul]:list-disc
                  [&_ul]:pl-6
                  [&_ol]:list-decimal
                  [&_ol]:pl-6
                  [&_li]:my-1
                "
                style={{
                  background: 'var(--card)',
                  border: '1.5px solid var(--border)',
                  color: 'var(--foreground)',
                  lineHeight: 1.8,
                  fontFamily: 'Outfit, sans-serif',
                }}
              />
            )}

            <div
              className="flex items-center justify-between text-xs"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <span>
                {getPlainText(chapter?.content ?? '')
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length}{' '}
                words
              </span>

              <span>
                {getPlainText(chapter?.content ?? '').length} characters
              </span>
            </div>
          </div>

          <div className="lg:col-span-1 space-y-4">
            <div
              className="rounded-2xl p-4 space-y-3"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-between">
                <p
                  className="text-xs font-semibold"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  Collaborators
                </p>

                <button
                  onClick={() => setShowInvite(true)}
                  className="text-xs font-medium hover:underline"
                  style={{ color: 'var(--foreground)' }}
                >
                  + Invite
                </button>
              </div>

              {COLLABORATORS.map(c => (
                <div key={c.id} className="flex items-center gap-2">
                  <div className="relative">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                      style={{
                        background: c.color,
                        color: 'var(--foreground)',
                      }}
                    >
                      {c.avatar}
                    </div>

                    {c.active && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2"
                        style={{
                          background: '#22FAD6',
                          borderColor: 'var(--card)',
                        }}
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p
                      className="text-xs font-medium truncate"
                      style={{ color: 'var(--foreground)' }}
                    >
                      {c.name}
                    </p>

                    <p
                      className="text-[10px]"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      {c.active ? 'Editing now' : 'Last seen 1h ago'}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div
              className="rounded-2xl p-4 space-y-3"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center justify-between">
                <p
                  className="text-xs font-semibold"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  Suggestions ({suggestions.filter(s => !s.resolved).length}{' '}
                  open)
                </p>

                <button
                  onClick={() => setShowSuggestionBox(b => !b)}
                  className="text-xs font-medium hover:underline"
                  style={{ color: 'var(--foreground)' }}
                >
                  + Add
                </button>
              </div>

              {showSuggestionBox && (
                <div className="space-y-2">
                  <textarea
                    value={newSuggestion}
                    onChange={e => setNewSuggestion(e.target.value)}
                    placeholder="Leave a suggestion or comment…"
                    rows={3}
                    className="w-full px-3 py-2 rounded-xl text-xs outline-none resize-none"
                    style={{
                      background: 'var(--background)',
                      border: '1px solid var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        if (!newSuggestion.trim()) return;

                        setSuggestions(prev => [
                          {
                            id: Date.now(),
                            user: '@you',
                            avatar: 'Y',
                            color: 'var(--primary)',
                            text: newSuggestion,
                            resolved: false,
                            time: 'just now',
                          },
                          ...prev,
                        ]);

                        setNewSuggestion('');
                        setShowSuggestionBox(false);
                      }}
                      className="flex-1 py-1.5 rounded-lg text-xs font-semibold"
                      style={{
                        background: 'var(--primary)',
                        color: 'var(--primary-foreground)',
                      }}
                    >
                      Post
                    </button>

                    <button
                      onClick={() => setShowSuggestionBox(false)}
                      className="flex-1 py-1.5 rounded-lg text-xs"
                      style={{
                        background: 'var(--muted)',
                        color: 'var(--muted-foreground)',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {suggestions.map(s => (
                  <div
                    key={s.id}
                    className="rounded-xl p-3 space-y-1.5"
                    style={{
                      background: s.resolved
                        ? 'var(--muted)'
                        : 'var(--surface-yellow)',
                      opacity: s.resolved ? 0.6 : 1,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <div
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold"
                          style={{
                            background: s.color,
                            color: 'var(--foreground)',
                          }}
                        >
                          {s.avatar}
                        </div>

                        <span
                          className="text-[10px] font-semibold"
                          style={{ color: 'var(--foreground)' }}
                        >
                          {s.user}
                        </span>
                      </div>

                      {!s.resolved && (
                        <button
                          onClick={() =>
                            setSuggestions(prev =>
                              prev.map(x =>
                                x.id === s.id
                                  ? { ...x, resolved: true }
                                  : x
                              )
                            )
                          }
                          className="text-[10px] hover:underline"
                          style={{ color: 'var(--muted-foreground)' }}
                        >
                          Resolve
                        </button>
                      )}
                    </div>

                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: 'var(--foreground)' }}
                    >
                      {s.text}
                    </p>

                    <p
                      className="text-[10px]"
                      style={{ color: 'var(--muted-foreground)' }}
                    >
                      {s.time} {s.resolved && '· Resolved'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {showInvite && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.4)' }}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6 space-y-4"
            style={{
              background: 'var(--background)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3
                className="font-semibold"
                style={{
                  fontFamily: 'Fraunces, serif',
                  color: 'var(--foreground)',
                }}
              >
                Invite Collaborator
              </h3>

              <button
                onClick={() => setShowInvite(false)}
                style={{ color: 'var(--muted-foreground)' }}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <p
              className="text-sm"
              style={{ color: 'var(--muted-foreground)' }}
            >
              Invite another author to co-write this story. They'll be able to
              edit chapters and leave suggestions.
            </p>

            <input
              type="text"
              value={inviteHandle}
              onChange={e => setInviteHandle(e.target.value)}
              placeholder="@author_handle"
              className="w-full px-4 py-3 rounded-xl text-sm outline-none"
              style={{
                background: 'var(--card)',
                border: '1.5px solid var(--border)',
                color: 'var(--foreground)',
              }}
            />

            <button
              onClick={() => setShowInvite(false)}
              className="w-full py-3 rounded-xl text-sm font-semibold transition-all hover:opacity-90"
              style={{
                background: 'var(--primary)',
                color: 'var(--primary-foreground)',
              }}
            >
              Send Invite
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
