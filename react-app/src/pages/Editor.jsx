import CollaborationPanel from './CollaborationPanel.jsx';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { genreLabel, localizedGenreOptions, tagName } from '../lib/tagRepository.js';
import { removeStoryCover, uploadStoryCover } from '../lib/coverRepository.js';
import { audioFileTypes, maxAudioBytes, uploadChapterAudio } from '../lib/audioRepository.js';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n/index.js';
import { LANGUAGE_OPTIONS } from '../locales/index.js';

// Caret offsets use DOM UTF-16 units, with explicit separators for block/BR
// boundaries. Never compare raw HTML offsets: formatting is not chapter text.
const CARET_BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'PRE']);
const DESCRIPTION_LIMIT = 2000;

// Chapter images must use a durable HTTP(S) URL, never executable/data URLs.
function safeChapterImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}



function editorTextModel(root) {
  const parts = [];
  const segments = [];
  const positions = new WeakMap();
  let length = 0;
  let lastCharacter = '';
  const append = (text, start, end, node = null) => {
    if (!text) return;
    segments.push({ from: length, to: length + text.length, start, end, node });
    parts.push(text);
    length += text.length;
    lastCharacter = text[text.length - 1];
  };
  const walk = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      positions.set(node, length);
      append(node.data, { node, offset: 0 }, { node, offset: node.length }, node);
      return;
    }
    const start = length;
    const boundaries = [length];
    const children = Array.from(node.childNodes);
    children.forEach((child, index) => {
      if (child.nodeName === 'IMG') {
        positions.set(child, [length]);
        append('\uFFFC', { node, offset: index }, { node, offset: index + 1 });
      } else if (child.nodeName === 'BR' || child.nodeName === 'HR') {
        positions.set(child, [length]);
        append('\n', { node, offset: index }, { node, offset: index + 1 });
      } else {
        walk(child);
        if (CARET_BLOCKS.has(child.nodeName) && (length === boundaries[index] || lastCharacter !== '\n')) {
          append('\n', { node: child, offset: child.childNodes.length }, { node, offset: index + 1 });
        }
      }
      boundaries.push(length);
    });
    positions.set(node, boundaries.length ? boundaries : [start]);
  };
  walk(root);
  return {
    text: parts.join(''),
    offsetAt(node, offset) {
      const position = positions.get(node);
      if (typeof position === 'number') return position + Math.min(offset, node.length);
      return position?.[Math.min(offset, position.length - 1)] ?? null;
    },
    pointAt(offset) {
      const target = Math.max(0, Math.min(offset, length));
      let low = 0;
      let high = segments.length - 1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        const segment = segments[mid];
        if (target < segment.from) high = mid - 1;
        else if (target >= segment.to) low = mid + 1;
        else if (segment.node) return { node: segment.node, offset: target - segment.from };
        else return target === segment.from ? segment.start : segment.end;
      }
      return segments[segments.length - 1]?.end ?? { node: root, offset: 0 };
    },
  };
}

function chapterTextChanges(before, after) {
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < before.length - prefix && suffix < after.length - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1;
  const oldText = before.slice(prefix, before.length - suffix);
  const newText = after.slice(prefix, after.length - suffix);
  const wrap = changes => [
    ...(prefix ? [{ type: 'equal', length: prefix }] : []),
    ...changes,
    ...(suffix ? [{ type: 'equal', length: suffix }] : []),
  ];
  if (!oldText.length) return wrap(newText.length ? [{ type: 'insert', length: newText.length }] : []);
  if (!newText.length) return wrap([{ type: 'delete', length: oldText.length }]);

  // Bounded Myers diff follows unchanged runs across multiple separate edits.
  // For very large rewrites, use the surviving prefix/suffix and a replacement
  // boundary instead of blocking typing with an unbounded comparison.
  let budget = 500000;
  const furthest = new Map([[1, 0]]);
  const trace = [];
  for (let distance = 0; distance <= Math.min(oldText.length + newText.length, 256); distance += 1) {
    trace.push(new Map(furthest));
    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      if (--budget < 0) return wrap([{ type: 'replace', oldLength: oldText.length, length: newText.length }]);
      let x = diagonal === -distance || (diagonal !== distance &&
        (furthest.get(diagonal - 1) ?? -Infinity) < (furthest.get(diagonal + 1) ?? -Infinity))
        ? (furthest.get(diagonal + 1) ?? 0) : (furthest.get(diagonal - 1) ?? 0) + 1;
      let y = x - diagonal;
      while (x < oldText.length && y < newText.length && oldText[x] === newText[y]) {
        x += 1;
        y += 1;
        if (--budget < 0) return wrap([{ type: 'replace', oldLength: oldText.length, length: newText.length }]);
      }
      furthest.set(diagonal, x);
      if (x < oldText.length || y < newText.length) continue;
      const reversed = [];
      for (let step = trace.length - 1; step >= 0; step -= 1) {
        const previous = trace[step];
        const k = x - y;
        const previousK = k === -step || (k !== step &&
          (previous.get(k - 1) ?? -Infinity) < (previous.get(k + 1) ?? -Infinity)) ? k + 1 : k - 1;
        const previousX = previous.get(previousK) ?? 0;
        const previousY = previousX - previousK;
        const equalLength = Math.min(x - previousX, y - previousY);
        if (equalLength > 0) {
          reversed.push({ type: 'equal', length: equalLength });
          x -= equalLength;
          y -= equalLength;
        }
        if (step === 0) break;
        if (x === previousX) { reversed.push({ type: 'insert', length: 1 }); y -= 1; }
        else { reversed.push({ type: 'delete', length: 1 }); x -= 1; }
      }
      return wrap(reversed.reverse());
    }
  }
  return wrap([{ type: 'replace', oldLength: oldText.length, length: newText.length }]);
}

function mapChapterOffset(offset, changes, affinity = 'right') {
  let oldPosition = 0;
  let newPosition = 0;
  for (const change of changes) {
    if (change.type === 'insert') {
      if (offset === oldPosition && affinity === 'left') return newPosition;
      newPosition += change.length;
    } else if (change.type === 'equal') {
      if (offset < oldPosition + change.length || (affinity === 'left' && offset === oldPosition + change.length)) {
        return newPosition + Math.max(0, offset - oldPosition);
      }
      oldPosition += change.length;
      newPosition += change.length;
    } else if (change.type === 'delete') {
      if (offset < oldPosition + change.length) return newPosition;
      oldPosition += change.length;
    } else {
      if (offset < oldPosition + change.oldLength) {
        return newPosition + (offset - oldPosition > change.oldLength / 2 ? change.length : 0);
      }
      oldPosition += change.oldLength;
      newPosition += change.length;
    }
  }
  return newPosition;
}

function replaceChapterHtml(editor, html, preserveSelection) {
  const incoming = document.createElement('div');
  incoming.innerHTML = html;
  normalizePageBreaks(incoming);
  html = incoming.innerHTML;

  if (editor.innerHTML === incoming.innerHTML) return;
  const selection = window.getSelection();
  const hasEditorFocus = editor === document.activeElement || editor.contains(document.activeElement);
  const canRestore = preserveSelection && hasEditorFocus && selection?.rangeCount &&
    editor.contains(selection.anchorNode) && editor.contains(selection.focusNode);
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  const scrollTop = editor.scrollTop;
  const scrollLeft = editor.scrollLeft;
  const oldModel = canRestore ? editorTextModel(editor) : null;
  const anchor = oldModel?.offsetAt(selection.anchorNode, selection.anchorOffset);
  const focus = oldModel?.offsetAt(selection.focusNode, selection.focusOffset);
  editor.innerHTML = html;
  if (!oldModel || anchor === null || focus === null) return;
  const newModel = editorTextModel(editor);
  const changes = chapterTextChanges(oldModel.text, newModel.text);
  const collapsed = anchor === focus;
  const nextAnchor = newModel.pointAt(mapChapterOffset(anchor, changes, collapsed || anchor < focus ? 'right' : 'left'));
  const nextFocus = newModel.pointAt(mapChapterOffset(focus, changes, collapsed || focus < anchor ? 'right' : 'left'));
  selection.setBaseAndExtent(nextAnchor.node, nextAnchor.offset, nextFocus.node, nextFocus.offset);
  editor.scrollTop = scrollTop;
  editor.scrollLeft = scrollLeft;
  window.scrollTo(scrollX, scrollY);
}

// HR is the existing saved page-break format. Keep it at chapter level so a
// quote or list cannot swallow a page boundary when the HTML is reloaded.
function pageBreakNeighbor(node, direction) {
  let neighbor = node[direction];
  while (neighbor?.nodeType === Node.TEXT_NODE && !neighbor.textContent.trim()) {
    neighbor = neighbor[direction];
  }
  return neighbor;
}

function normalizePageBreaks(editor) {
  editor.querySelectorAll('hr').forEach(marker => {
    let top = marker;
    while (top.parentNode && top.parentNode !== editor) top = top.parentNode;
    if (top !== marker) {
      const tailRange = document.createRange();
      tailRange.setStartAfter(marker);
      tailRange.setEndAfter(top);
      const tail = tailRange.extractContents();
      marker.remove();
      top.after(marker);
      marker.after(tail);
    }
    marker.setAttribute('data-page-break', 'true');
    marker.setAttribute('contenteditable', 'false');
    marker.setAttribute('aria-label', i18n.t('editor.pageBreak'));
    // Inline styles survive saving and do not depend on a global HR rule.
    marker.style.cssText = 'display:block;border:0;border-top:2px dashed #9ca3af;margin:24px 0;clear:both;break-after:page;';
  });
  editor.querySelectorAll('hr').forEach(marker => {
    for (const direction of ['previousSibling', 'nextSibling']) {
      const neighbor = pageBreakNeighbor(marker, direction);
      if (!neighbor || neighbor.nodeName === 'HR' || neighbor.nodeName === 'IMG' ||
          (neighbor.nodeType === Node.ELEMENT_NODE && neighbor.getAttribute('contenteditable') === 'false')) {
        const paragraph = document.createElement('p');
        paragraph.append(document.createElement('br'));
        if (direction === 'previousSibling') marker.before(paragraph);
        else marker.after(paragraph);
      } else if (['P', 'DIV', 'H1', 'H2', 'BLOCKQUOTE'].includes(neighbor.nodeName) &&
          !neighbor.textContent.trim() && !neighbor.querySelector('br,img,hr,ul,ol')) {
        // Splitting an empty paragraph moves its BR into the extracted tail.
        // Restore its caret line, including gaps between consecutive breaks.
        neighbor.append(document.createElement('br'));
      }
    }
  });
}

function insertEditorPageBreak(editor) {
  if (!editor) return;
  editor.focus();
  const selection = window.getSelection();
  const range = selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)
    ? selection.getRangeAt(0) : document.createRange();
  if (!editor.contains(range.commonAncestorContainer)) {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  range.deleteContents();
  // Extract through the chapter root. Range clones formatting ancestors on
  // either side, preserving quoted text while placing the break outside it.
  const tailRange = document.createRange();
  tailRange.setStart(range.startContainer, range.startOffset);
  tailRange.setEnd(editor, editor.childNodes.length);
  const tail = tailRange.extractContents();
  const marker = document.createElement('hr');
  editor.append(marker);
  if (tail.textContent || tail.querySelector('hr,img')) editor.append(tail);
  else {
    const paragraph = document.createElement('p');
    paragraph.append(document.createElement('br'));
    editor.append(paragraph);
  }
  normalizePageBreaks(editor);
  const next = pageBreakNeighbor(marker, 'nextSibling');
  range.selectNodeContents(next);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function toggleEditorQuote(editor) {
  if (!editor) return;
  editor.focus();
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;
  const model = editorTextModel(editor);
  const anchor = model.offsetAt(selection.anchorNode, selection.anchorOffset);
  const focus = model.offsetAt(selection.focusNode, selection.focusOffset);
  const topLevel = node => {
    while (node && node.parentNode !== editor) node = node.parentNode;
    return node;
  };
  const start = range.startContainer === editor
    ? editor.childNodes[range.startOffset] : topLevel(range.startContainer);
  const end = topLevel(range.endContainer);
  const children = Array.from(editor.childNodes);
  const selected = range.collapsed
    ? [start].filter(Boolean)
    : children.filter(node => range.intersectsNode(node) &&
      !(node === end && range.endOffset === 0));
  const content = selected.filter(node => node.nodeName !== 'HR');
  if (!content.length) {
    if (!range.collapsed) return;
    const quote = document.createElement('blockquote');
    const paragraph = document.createElement('p');
    paragraph.append(document.createElement('br'));
    quote.append(paragraph);
    range.insertNode(quote);
    range.selectNodeContents(paragraph);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  if (content.every(node => node.nodeName === 'BLOCKQUOTE')) {
    content.forEach(quote => quote.replaceWith(...quote.childNodes));
  } else {
    let quote = null;
    selected.forEach(node => {
      if (node.nodeName === 'HR') { quote = null; return; }
      if (!quote) {
        quote = document.createElement('blockquote');
        node.before(quote);
      }
      if (node.nodeName === 'BLOCKQUOTE') {
        quote.append(...node.childNodes);
        node.remove();
      } else quote.append(node);
    });
  }
  normalizePageBreaks(editor);
  if (anchor !== null && focus !== null) {
    const next = editorTextModel(editor);
    const a = next.pointAt(anchor);
    const f = next.pointAt(focus);
    selection.setBaseAndExtent(a.node, a.offset, f.node, f.offset);
  }
}

const createTemporaryChapter = chapterNum => ({
  id: `new-${crypto.randomUUID()}`,
  chapterNum,
  title: '',
  content: '',
  status: 'draft',
  isTemporary: true,
});

const chapterFromApi = chapter => ({
  id: chapter.chapterId ?? chapter.id,
  chapterNum: Number(chapter.chapterNum),
  title: chapter.chapterTitle ?? chapter.title ?? '',
  content: chapter.chapterBody ?? chapter.content ?? '',
  status: chapter.status ?? 'draft',
  // Partial save/live responses may omit audio metadata; preserve it locally.
  ...(Object.prototype.hasOwnProperty.call(chapter, 'audioUrl')
    ? { audioUrl: chapter.audioUrl ?? null } : {}),
  isTemporary: false,
});

const storyFromApi = story => ({
  id: story.storyId ?? story.id,
  title: story.storyTitle ?? story.title ?? '',
  description: story.description ?? '',
  genres: Array.isArray(story.genres) && story.genres.length > 0 ? story.genres : (story.genre ? [story.genre] : []),
  status: story.status ?? 'draft',
  coverUrl: story.coverUrl ?? null,
});

function errorMessage(data, fallback) {
  return data?.error || data?.message || fallback;
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.success) {
    const error = new Error(errorMessage(data, i18n.t('editor.requestError')));
    error.status = response.status;
    throw error;
  }

  return data;
}

const TEXT_COLORS = [['editor.black', '#111827'], ['editor.red', '#dc2626'], ['editor.blue', '#2563eb'], ['editor.green', '#15803d'], ['editor.purple', '#7e22ce']];
const HIGHLIGHT_COLORS = [['editor.yellow', '#fde047'], ['editor.green', '#bbf7d0'], ['editor.pink', '#fbcfe8'], ['editor.blue', '#bfdbfe'], ['editor.none', 'transparent']];
const FONT_OPTIONS = [['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Courier', 'Courier New'], ['Times', 'Times New Roman']];
const COVER_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_CHAPTER_IMAGE_BYTES = 2 * 1024 * 1024;

async function hasSupportedCoverSignature(file) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
  const matchesType =
    (file.type === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (file.type === 'image/png' && bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === 'PNG' && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) ||
    (file.type === 'image/webp' && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP');
  if (!matchesType) return false;
  try {
    const image = await createImageBitmap(file);
    const valid = image.width > 0 && image.height > 0;
    image.close();
    return valid;
  } catch {
    return false;
  }
}

const TOOLBAR_ACTIONS = [
  ['H1', 'block', 'h1'], ['H2', 'block', 'h2'], ['B', 'format', 'bold'], ['I', 'format', 'italic'], ['U', 'format', 'underline'], ['S̶', 'format', 'strikeThrough'],
  ['Page Break', 'pageBreak', null], ['❝', 'block', 'blockquote'], ['•', 'format', 'insertUnorderedList'], ['1.', 'format', 'insertOrderedList'],
];

export default function Editor() {
  const [searchParams] = useSearchParams();
  const initialStoryId = searchParams.get('storyId');
  // A different route gets an entirely new editor session, never old chapter state.
  return <EditorSession key={initialStoryId ?? 'new-story'} initialStoryId={initialStoryId} />;
}

function EditorSession({ initialStoryId }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [isOwner, setIsOwner] = useState(!initialStoryId);
  const [creatorUsername, setCreatorUsername] = useState('');
  const [accessRevoked, setAccessRevoked] = useState(false);
  const mountedRef = useRef(false);
  const blockedRef = useRef(false);
  const sessionControllerRef = useRef(null);
  const createdStoryRef = useRef(null);
  const createdChaptersRef = useRef(new Map());
  const dirtyRef = useRef(new Set());
  const inFlightIdsRef = useRef(new Set());
  const [liveError, setLiveError] = useState('');
  const [storyId, setStoryId] = useState(initialStoryId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionWasTruncated, setDescriptionWasTruncated] = useState(false);
  const [genres, setGenres] = useState([]);
  const [storyStatus, setStoryStatus] = useState('draft');
  const [savedCoverUrl, setSavedCoverUrl] = useState(null);
  const [coverChange, setCoverChange] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState(null);
  const [coverError, setCoverError] = useState('');
  const [audioError, setAudioError] = useState(null);
  const [audioUploading, setAudioUploading] = useState(false);
  const [chapters, setChapters] = useState([]);
  const [activeChapterId, setActiveChapterId] = useState(null);
  const [dirtyChapterIds, setDirtyChapterIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveStatus, setSaveStatus] = useState('saved');
  const [saveError, setSaveError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [tagError, setTagError] = useState('');
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [formatMenu, setFormatMenu] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingStory, setDeletingStory] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const editorRef = useRef(null);
  const deleteCancelRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const displayedEditorRef = useRef(null);
  const displayedChapterRef = useRef(null);
  const composingRef = useRef(false);
  const tagMenuRef = useRef(null);
  const initializedRef = useRef(false);
  const savingRef = useRef(false);
  const revisionRef = useRef(0);
  const savedRevisionRef = useRef(0);
  const coverInputRef = useRef(null);
  const chapterImageInputRef = useRef(null);
  const imageInsertionRef = useRef(null);
  const imageUploadBusyRef = useRef(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageError, setImageError] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const audioInputRef = useRef(null);

  useEffect(() => {
    if (!deleteDialogOpen) return undefined;
    const previousFocus = document.activeElement;
    deleteCancelRef.current?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [deleteDialogOpen]);

  useEffect(() => {
    if (!deleteDialogOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !deletingStory) setDeleteDialogOpen(false);
      if (event.key !== 'Tab') return;
      const buttons = [...(deleteDialogRef.current?.querySelectorAll('button:not(:disabled)') ?? [])];
      if (buttons.length === 0) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteDialogOpen, deletingStory]);

  const deleteStory = async () => {
    if (!storyId || !isOwner || deletingStory) return;
    setDeletingStory(true);
    setDeleteError('');
    try {
      await request(`backend/DeleteStory.php?storyId=${encodeURIComponent(storyId)}`, { method: 'DELETE' });
      blockedRef.current = true;
      navigate('/write', { replace: true, state: { flash: t('editor.deletedSuccess', { title }), flashType: 'success' } });
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : t('editor.deleteError'));
      setDeletingStory(false);
    }
  };

  const activeChapter = useMemo(
    () => chapters.find(chapter => chapter.id === activeChapterId) ?? null,
    [chapters, activeChapterId]
  );

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterNum - b.chapterNum),
    [chapters]
  );

  const getPlainText = html => {
    const element = document.createElement('div');
    element.innerHTML = html || '';
    return element.textContent || '';
  };

  const markDirty = chapterId => {
    if (chapterId) dirtyRef.current.add(chapterId);
    revisionRef.current += 1;
    setSaveStatus('unsaved');
    setSaveError('');
    if (chapterId) {
      setDirtyChapterIds(previous => new Set(previous).add(chapterId));
    }
  };

  useEffect(() => {
    let cancelled = false;
    initializedRef.current = false;
    mountedRef.current = true;
    blockedRef.current = false;
    const controller = new AbortController();
    sessionControllerRef.current = controller;

    async function loadEditor() {
      setLoading(true);
      setLoadError('');
      setSaveError('');
      setTagError('');
      setCoverError('');

      if (!initialStoryId) {
        const firstChapter = createTemporaryChapter(1);
        if (!cancelled) {
          setIsOwner(true);
          setAccessRevoked(false);
          dirtyRef.current.clear();
          setStoryId(null);
          setTitle('');
          setDescription('');
          setGenres([]);
          setStoryStatus('draft');
          setSavedCoverUrl(null);
          setCoverChange(null);
          setChapters([firstChapter]);
          setActiveChapterId(firstChapter.id);
          setDirtyChapterIds(new Set());
          setSaveStatus('saved');
          savedRevisionRef.current = revisionRef.current;
          initializedRef.current = true;
          setLoading(false);
        }
        return;
      }

      try {
        const [storyData, chaptersData] = await Promise.all([
          request(`backend/GetMyStory.php?storyId=${encodeURIComponent(initialStoryId)}`, {
            method: 'GET', signal: controller.signal,
          }),
          request(`backend/GetChapters.php?storyId=${encodeURIComponent(initialStoryId)}`, {
            method: 'GET', signal: controller.signal,
          }),
        ]);

        if (cancelled) return;

        const story = storyFromApi(storyData.story ?? storyData);
        const loadedChapters = (chaptersData.chapters ?? []).map(chapterFromApi);

        if (typeof storyData.story?.isOwner !== 'boolean') throw new Error(t('editor.accessMissing'));
        setIsOwner(storyData.story.isOwner);
        setCreatorUsername(storyData.story.creatorUsername ?? '');
        setAccessRevoked(false);
        dirtyRef.current.clear();
        setStoryId(story.id);
        setTitle(story.title);
        setDescription(story.description);
        setDescriptionWasTruncated(false);
        setGenres(story.genres);
        setStoryStatus(story.status);
        setSavedCoverUrl(story.coverUrl);
        setCoverChange(null);
        setChapters(loadedChapters);
        setActiveChapterId(loadedChapters[0]?.id ?? null);
        setDirtyChapterIds(new Set());
        setSaveStatus('saved');
        savedRevisionRef.current = revisionRef.current;
        initializedRef.current = true;
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : t('editor.loadStoryError'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadEditor();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      controller.abort();
    };
  }, [initialStoryId, t]);

  useEffect(() => {
    if (!coverPreviewUrl) return undefined;
    return () => URL.revokeObjectURL(coverPreviewUrl);
  }, [coverPreviewUrl]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (showPreview || !editor) {
      displayedEditorRef.current = null;
      return;
    }
    if (composingRef.current) return;
    const content = activeChapter?.content ?? '';
    if (editor.innerHTML !== content) {
      const sameChapter = displayedEditorRef.current === editor && displayedChapterRef.current === activeChapterId;
      replaceChapterHtml(editor, content, sameChapter);
    }
    displayedEditorRef.current = editor;
    displayedChapterRef.current = activeChapterId;
  }, [activeChapterId, activeChapter?.content, showPreview]);

  useEffect(() => {
    if (!tagMenuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!tagMenuRef.current?.contains(event.target)) setTagMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [tagMenuOpen]);

  useEffect(() => {
    if (!saveNotice) return undefined;
    const timeout = window.setTimeout(() => setSaveNotice(''), 3000);
    return () => window.clearTimeout(timeout);
  }, [saveNotice]);


  useEffect(() => {
    if (loading || loadError || !activeChapterId || String(activeChapterId).startsWith('new-') || accessRevoked) return;
    let closed = false;
    const stream = new EventSource('backend/CollaborativeEvents.php?chapterId=' +
      encodeURIComponent(activeChapterId), {withCredentials:true});
    stream.addEventListener('chapter-update', event => {
      if (closed || blockedRef.current) return;
      try {
        const data = JSON.parse(event.data);
        if (Number(data.chapterId) !== Number(activeChapterId) ||
            Number(data.storyId) !== Number(storyId) ||
            typeof data.chapterBody !== 'string' ||
            !(data.chapterTitle === null || typeof data.chapterTitle === 'string')) return;
        setLiveError('');
        if (composingRef.current || dirtyRef.current.has(activeChapterId) || inFlightIdsRef.current.has(activeChapterId)) return;
        const incoming = chapterFromApi(data);
        setChapters(previous => previous.map(c => c.id === activeChapterId ? { ...c, ...incoming } : c));
      } catch { setLiveError(t('editor.liveReadError')); }
    });
    stream.addEventListener('access-revoked', () => {
      if (closed) return;
      blockedRef.current = true;
      setAccessRevoked(true);
      setLiveError(t('editor.accessRemoved'));
      stream.close();
    });
    stream.onerror = () => {
      if (!closed && !blockedRef.current) setLiveError(t('editor.disconnected'));
    };
    return () => { closed = true; stream.close(); };
  }, [activeChapterId, storyId, accessRevoked, loading, loadError, t]);

  const chooseTag = (tagId) => {
    const name = tagName(tagId);
    if (genres.includes(name)) {
      setTagError(t('editor.duplicateTag'));
      return;
    }
    setGenres(previous => [...previous, name]);
    setTagError('');
    setTagMenuOpen(false);
    markDirty();
  };

  const deleteTag = (name) => {
    setGenres(previous => previous.filter(genre => genre !== name));
    setTagError('');
    markDirty();
  };

  const chooseCover = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!COVER_IMAGE_TYPES.has(file.type) || !(await hasSupportedCoverSignature(file))) {
      setCoverError(t('editor.unsupportedImage'));
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setCoverError(t('editor.coverTooLarge'));
      return;
    }
    setCoverError('');
    setCoverPreviewUrl(URL.createObjectURL(file));
    setCoverChange({ type: 'upload', file });
    setSaveError('');
    setSaveNotice('');
  };

  const clearCover = () => {
    setCoverChange({ type: 'remove' });
    setCoverPreviewUrl(null);
    setCoverError('');
    setSaveError('');
    setSaveNotice('');
  };

  const chooseAudio = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !isOwner || blockedRef.current || audioUploading || !activeChapter || activeChapter.isTemporary) return;
    const chapterId = activeChapter.id;
    if (!audioFileTypes.includes(file.type) || !file.name.toLowerCase().endsWith('.mp3')) {
      setAudioError({ chapterId, message: t('editor.unsupportedAudio') });
      return;
    }
    if (file.size > maxAudioBytes) {
      setAudioError({ chapterId, message: t('editor.audioTooLarge') });
      return;
    }
    setAudioError(null);
    setAudioUploading(true);
    try {
      const audioUrl = await uploadChapterAudio(chapterId, file);
      if (!mountedRef.current || blockedRef.current) return;
      setChapters(previous => previous.map(chapter => chapter.id === chapterId ? { ...chapter, audioUrl } : chapter));
      setSaveNotice(t('editor.audioUploaded'));
    } catch (error) {
      if (mountedRef.current) setAudioError({ chapterId, message: error.message || t('editor.audioUploadError') });
    } finally {
      if (mountedRef.current) setAudioUploading(false);
    }
  };

  const ensureSession = () => {
    if (!mountedRef.current || blockedRef.current) {
      const error = new Error(t('editor.sessionUnavailable'));
      error.name = 'AbortError';
      throw error;
    }
  };

  const createStoryIfNeeded = async () => {
    if (storyId || createdStoryRef.current) return storyId || createdStoryRef.current;

    const data = await request('backend/CreateStory.php', {
      signal: sessionControllerRef.current.signal,
      method: 'POST',
      body: JSON.stringify({ storyTitle: title.trim(), description: description.trim(), genres }),
    });
    ensureSession();
    const created = storyFromApi(data.story ?? data);
    const createdStoryId = created.id ?? data.storyId;

    if (!createdStoryId) throw new Error(t('editor.createStoryMissingId'));

    createdStoryRef.current = createdStoryId;
    setStoryId(createdStoryId);
    return createdStoryId;
  };

  // Commit each acknowledged chapter independently. A later metadata/cover
  // failure must not forget a CreateChapter ID and recreate it on retry.
  const acceptChapter = (snapshot, saved) => {
    ensureSession();
    if (snapshot.id !== saved.id) {
      inFlightIdsRef.current.add(saved.id);
      if (dirtyRef.current.delete(snapshot.id)) dirtyRef.current.add(saved.id);
      setDirtyChapterIds(previous => new Set([...previous].map(id => id === snapshot.id ? saved.id : id)));
    }
    setChapters(previous => previous.map(current => {
      if (current.id !== snapshot.id && current.id !== saved.id) return current;
      if (current.title !== snapshot.title || current.content !== snapshot.content) {
        return { ...current, id: saved.id, chapterNum: saved.chapterNum,
          status: saved.status, isTemporary: false };
      }
      return { ...current, ...saved };
    }));
    setActiveChapterId(previous => previous === snapshot.id ? saved.id : previous);
  };

  const persist = async ({ publishActiveChapter = false, manual = false, navigateAfterSave = true } = {}) => {
    if (!initializedRef.current || savingRef.current || composingRef.current || blockedRef.current ||
        accessRevoked || loading || loadError) return false;
    if (publishActiveChapter && !isOwner) return false;
    const storyTitle = title.trim();
    const currentChapter = chapters.find(chapter => chapter.id === activeChapterId);
    if (!storyTitle) {
      if (manual) setSaveError(t('editor.storyTitleRequired'));
      return false;
    }
    if (publishActiveChapter) {
      if (!currentChapter?.title.trim()) {
        setSaveError(t('editor.chapterTitleRequired'));
        return false;
      }
      if (!getPlainText(currentChapter.content).trim() && !new DOMParser().parseFromString(currentChapter.content, 'text/html').querySelector('img')) {
        setSaveError(t('editor.chapterContentRequired'));
        return false;
      }
    }

    savingRef.current = true;
    const savingRevision = revisionRef.current;
    setSaveStatus('saving');
    setSaveError('');

    try {
      ensureSession();
      const savedStoryId = await createStoryIfNeeded();
      ensureSession();
      const post = async (url, body) => {
        ensureSession();
        const data = await request(url, {
          method: 'POST', signal: sessionControllerRef.current.signal,
          body: JSON.stringify(body),
        });
        ensureSession();
        return data;
      };

      for (const chapter of sortedChapters) {
        const publishing = publishActiveChapter && chapter.id === activeChapterId;
        if (!chapter.isTemporary && !dirtyChapterIds.has(chapter.id) && !publishing) continue;
        inFlightIdsRef.current.add(chapter.id);
        let working = chapter;
        if (chapter.isTemporary) {
          let created = createdChaptersRef.current.get(chapter.id);
          if (!created) {
            const data = await post('backend/CreateChapter.php', {
              storyId: savedStoryId, chapterTitle: chapter.title, chapterBody: chapter.content,
            });
            created = chapterFromApi(data.chapter ?? data);
            if (!created.id) throw new Error(t('editor.createChapterMissingId'));
            createdChaptersRef.current.set(chapter.id, created);
            acceptChapter(chapter, created);
          }
          working = { ...chapter, id: created.id, chapterNum: created.chapterNum, isTemporary: false };
          // Newly acknowledged creates need no second write except for publishing.
          if (!publishing) continue;
        }
        const data = await post('backend/UpdateChapter.php', {
          chapterId: working.id, chapterTitle: working.title, chapterBody: working.content,
          ...(publishing ? { chapterStatus: 'published' } : {}),
        });
        const updated = chapterFromApi(data.chapter ?? data);
        if (!updated.id) throw new Error(t('editor.updateChapterMissingId'));
        acceptChapter(working, updated);
      }

      if (isOwner) {
        // Publishing the active chapter also makes its story visible.
        // Update local visibility only after the server acknowledges it.
        const nextStoryStatus = publishActiveChapter ? 'published' : storyStatus;
        await post('backend/UpdateStory.php', {
          storyId: savedStoryId, storyTitle, description: description.trim(), genres, storyStatus: nextStoryStatus,
        });
        setStoryStatus(nextStoryStatus);
      }
      if (isOwner && manual && coverChange?.type === 'upload') {
        const coverUrl = await uploadStoryCover(savedStoryId, coverChange.file);
        ensureSession();
        setSavedCoverUrl(coverUrl);
        setCoverChange(previous => previous === coverChange ? null : previous);
        setCoverPreviewUrl(null);
        setSaveNotice(t(storyStatus === 'published' ? 'editor.publishedUpdated' : 'editor.coverSaved'));
      } else if (isOwner && manual && coverChange?.type === 'remove') {
        if (savedCoverUrl) await removeStoryCover(savedStoryId);
        ensureSession();
        setSavedCoverUrl(null);
        setCoverChange(previous => previous === coverChange ? null : previous);
        setSaveNotice(t(storyStatus === 'published' ? 'editor.publishedUpdated' : 'editor.coverRemoved'));
      }

      ensureSession();
      savedRevisionRef.current = savingRevision;
      if (revisionRef.current === savingRevision) {
        dirtyRef.current.clear();
        setDirtyChapterIds(new Set());
        setSaveStatus('saved');
      } else {
        setSaveStatus('unsaved');
      }
      if (navigateAfterSave && !initialStoryId && revisionRef.current === savingRevision)
        navigate(`/editor?storyId=${encodeURIComponent(savedStoryId)}`, { replace: true });
      return true;
    } catch (error) {
      if (!mountedRef.current) return false;
      if (error.status === 401 || (!isOwner && error.status === 403)) {
        blockedRef.current = true;
        setAccessRevoked(true);
        setLiveError(error.message);
      }
      setSaveStatus(error.status === 409 ? 'conflict' : 'unsaved');
      if (error.name !== 'AbortError') setSaveError(error.message || t('editor.saveError'));
      return false;
    } finally {
      inFlightIdsRef.current.clear();
      savingRef.current = false;
    }
  };

  useEffect(() => {
    if (!initializedRef.current || blockedRef.current || accessRevoked || loading ||
        loadError || saveStatus !== 'unsaved') return undefined;
    const timer = window.setTimeout(() => persist(), 2000);
    return () => window.clearTimeout(timer);
  }, [title, description, genres, chapters, saveStatus, storyStatus, accessRevoked, loading, loadError]); // Every meaningful story/chapter edit resets the 2-second debounce.

  const updateActiveChapter = changes => {
    if (blockedRef.current || loading || loadError) return;
    setChapters(previous =>
      previous.map(chapter =>
        chapter.id === activeChapterId ? { ...chapter, ...changes } : chapter
      )
    );
    markDirty(activeChapterId);
  };

  const addChapter = () => {
    if (blockedRef.current || accessRevoked || loading || loadError) return;
    const nextNumber = Math.max(0, ...chapters.map(chapter => chapter.chapterNum)) + 1;
    const newChapter = createTemporaryChapter(nextNumber);
    setChapters(previous => [...previous, newChapter]);
    setActiveChapterId(newChapter.id);
    markDirty();
  };

  const normalizeEditorHtml = editor => {
    editor?.querySelectorAll('p').forEach(paragraph => {
      Array.from(paragraph.children).forEach(child => {
        if (child.tagName === 'UL' || child.tagName === 'OL') {
          paragraph.parentNode.insertBefore(child, paragraph);
          if (!paragraph.textContent.trim()) paragraph.remove();
        }
      });
    });
  };

  const syncEditorContent = () => {
    if (!editorRef.current) return;
    normalizeEditorHtml(editorRef.current);
    replaceChapterHtml(editorRef.current, editorRef.current.innerHTML, true);
    updateActiveChapter({ content: editorRef.current.innerHTML });
  };

  const applyFormat = (command, value = null) => {
    if (blockedRef.current) return;
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditorContent();
  };

  const toggleBlockFormat = tagName => {
    if (blockedRef.current) return;
    if (tagName === 'blockquote') {
      toggleEditorQuote(editorRef.current);
      syncEditorContent();
      return;
    }
    editorRef.current?.focus();
    const currentBlock = document.queryCommandValue('formatBlock').replace(/[<>]/g, '').toLowerCase();
    document.execCommand('formatBlock', false, currentBlock === tagName ? 'p' : tagName);
    normalizePageBreaks(editorRef.current);
    syncEditorContent();
  };

  // Keep the actual DOM range across the file picker. Never insert into a
  // different chapter or overwrite typing/live updates received during upload.
  const beginImageInsertion = () => {
    const editor = editorRef.current;
    if (!editor || blockedRef.current || imageUploadBusyRef.current) return;
    setImageError('');
    if (!(storyId || createdStoryRef.current)) {
      setImageError(t('editor.saveBeforeImage'));
      return;
    }
    const selection = window.getSelection();
    const range = selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)
      ? selection.getRangeAt(0).cloneRange() : document.createRange();
    if (!editor.contains(range.commonAncestorContainer)) {
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    // Insert after the selection rather than deleting selected writing.
    range.collapse(false);
    imageInsertionRef.current = { editor, range, html: editor.innerHTML, chapterId: activeChapterId };
    chapterImageInputRef.current?.click();
  };

  const uploadChapterImage = async event => {
    const file = event.target.files?.[0];
    event.target.value = ''; // Selecting the same file again must work after failure.
    const target = imageInsertionRef.current;
    if (!file || !target || imageUploadBusyRef.current) return;
    imageUploadBusyRef.current = true;
    setImageUploading(true);
    setImageError('');
    try {
      if (!COVER_IMAGE_TYPES.has(file.type)) throw new Error(t('editor.unsupportedImage'));
      if (file.size > MAX_CHAPTER_IMAGE_BYTES) throw new Error(t('editor.imageTooLarge'));
      if (!(await hasSupportedCoverSignature(file))) throw new Error(t('editor.invalidImage'));
      ensureSession();
      const form = new FormData();
      form.append('image', file);
      form.append('storyId', storyId || createdStoryRef.current);
      if (!String(target.chapterId).startsWith('new-')) form.append('chapterId', target.chapterId);
      // Do not use request(): its JSON Content-Type breaks multipart uploads.
      const response = await fetch('backend/UploadChapterImage.php', {
        method: 'POST', credentials: 'include', body: form,
        signal: sessionControllerRef.current.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success !== true) throw new Error(errorMessage(data, t('editor.imageUploadFailed')));
      const src = safeChapterImageUrl(data.imageUrl);
      if (!src) throw new Error(t('editor.invalidImageUrl'));
      ensureSession();
      if (editorRef.current !== target.editor || !target.editor.isConnected ||
          target.editor.innerHTML !== target.html || !target.editor.contains(target.range.startContainer)) {
        throw new Error(t('editor.chapterChanged'));
      }
      const image = document.createElement('img');
      image.src = src;
      image.alt = file.name.replace(/\.[^.]+$/, '');
      image.style.cssText = 'display:block;max-width:100%;height:auto;margin:16px 0;';
      target.range.insertNode(image);
      // Keep an editable caret location after an image at the end of a chapter.
      const after = document.createTextNode('');
      image.after(after);
      target.range.setStartAfter(image);
      target.range.collapse(true);
      target.editor.focus();
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(target.range);
      setSelectedImage(null);
      syncEditorContent();
    } catch (error) {
      if (mountedRef.current && error.name !== 'AbortError') setImageError(error.message || t('editor.imageUploadFailed'));
    } finally {
      imageUploadBusyRef.current = false;
      if (mountedRef.current) setImageUploading(false);
    }
  };

  const selectChapterImage = event => {
    const image = event.target.closest('img');
    setSelectedImage(image && editorRef.current?.contains(image) ? image : null);
    if (image) {
      const range = document.createRange();
      range.selectNode(image);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  const removeChapterImage = () => {
    if (blockedRef.current || imageUploadBusyRef.current || !editorRef.current?.contains(selectedImage)) return;
    selectedImage.remove();
    setSelectedImage(null);
    syncEditorContent();
  };

  const manualSave = () => persist({ manual: true });

  const setActiveChapterToPublish = async () => {
    await persist({ publishActiveChapter: true, manual: true });

  };

  const setStoryVisibility = async nextStatus => {
    if (!isOwner || blockedRef.current) return;
    const didSave = await persist({ manual: true, navigateAfterSave: false });
    if (!didSave) return;

    try {
      ensureSession();
      const data = await request('backend/UpdateStory.php', {
        signal: sessionControllerRef.current.signal,
        method: 'POST',
        body: JSON.stringify({
          storyId: storyId || createdStoryRef.current,
          storyTitle: title.trim(),
          description: description.trim(),
          genres,
          storyStatus: nextStatus,
        }),
      });
      ensureSession();
      const updatedStory = storyFromApi(data.story ?? data);
      setStoryStatus(updatedStory.status ?? nextStatus);
      if (!initialStoryId && revisionRef.current === savedRevisionRef.current)
        navigate(`/editor?storyId=${encodeURIComponent(storyId || createdStoryRef.current)}`, { replace: true });
    } catch (error) {
      if (!mountedRef.current) return;
      setSaveError(error instanceof Error ? error.message : t('editor.visibilityError'));
    }
  };

  const wordCount = getPlainText(activeChapter?.content).trim().split(/\s+/).filter(Boolean).length;
  const descriptionLength = Array.from(description).length;
  const descriptionAtLimit = descriptionLength >= DESCRIPTION_LIMIT;
  const updateDescription = value => {
    const characters = Array.from(value);
    setDescriptionWasTruncated(characters.length > DESCRIPTION_LIMIT);
    const nextDescription = characters.slice(0, DESCRIPTION_LIMIT).join('');
    if (nextDescription !== description) {
      setDescription(nextDescription);
      markDirty();
    }
  };
  const chapterIsSetToPublish =
    activeChapter?.status === 'published' && storyStatus === 'published' && !dirtyChapterIds.has(activeChapter.id);
  const displayedCoverUrl = coverChange?.type === 'remove' ? null : coverPreviewUrl || savedCoverUrl;
  const hasUnsavedCover = Boolean(coverChange);

  if (loading) return <div role="status" className="p-5">{t('editor.loadingEditor')}</div>;
  if (loadError) return <div role="alert" className="p-5">{loadError}</div>;

  return (
    <div className="min-h-screen pb-20 md:pb-8" style={{ background: 'var(--background)' }}>
      <div className="max-w-5xl mx-auto px-4 py-5 space-y-4">
        <header className="flex items-center justify-between gap-3 flex-wrap">
          <h1 className="text-xl font-semibold" style={{ fontFamily: 'Fraunces, serif', color: 'var(--foreground)' }}>{t('editor.storyEditor')}</h1>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
              {t(saveStatus === 'saving' ? 'common.saving' : saveStatus === 'saved' && !hasUnsavedCover ? 'editor.saved' : 'editor.unsavedChanges')}
            </span>
            <button onClick={() => setShowPreview(value => !value)} className="px-3 py-2 rounded-xl text-xs font-medium" style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
              {t(showPreview ? 'editor.edit' : 'editor.preview')}
            </button>
            <button onClick={manualSave} disabled={accessRevoked || loading || saveStatus === 'saving'} className="px-3 py-2 rounded-xl text-xs font-medium disabled:opacity-50" style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>{t('common.save')}</button>
            {isOwner && <button onClick={setActiveChapterToPublish} disabled={accessRevoked || loading || saveStatus === 'saving' || !activeChapter || chapterIsSetToPublish} className="px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50" style={{ background: chapterIsSetToPublish ? 'var(--muted)' : 'var(--primary)', color: chapterIsSetToPublish ? 'var(--muted-foreground)' : 'var(--primary-foreground)' }}>{t('editor.publish')}</button>}
          </div>
        </header>

        {saveError && <div role="alert" className="rounded-xl px-4 py-3 text-sm" style={{ background: 'var(--card)', border: '1px solid var(--danger)', color: 'var(--danger)' }}>{saveError}</div>}
        {saveNotice && <div role="status" className="rounded-lg border px-4 py-2 text-sm font-medium" style={{ background: 'color-mix(in srgb, var(--success) 16%, var(--background))', borderColor: 'var(--success)', color: 'var(--foreground)' }}>
          {saveNotice}
        </div>}
        {!isOwner && !loading && <p>{t('editor.collaboratingOnAStoryBy')}{creatorUsername}</p>}
        {liveError && <p role="status">{liveError}</p>}
        {loadError && <div role="alert" className="rounded-xl px-4 py-3 text-sm" style={{ background: 'var(--card)', border: '1px solid var(--danger)', color: 'var(--danger)' }}>{loadError}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <aside className="lg:col-span-1 space-y-4">
            <section className="rounded-2xl p-4 space-y-3" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              <p className="text-xs font-semibold" style={{ color: 'var(--muted-foreground)' }}>{t('editor.storyDetails')}</p>
              <input readOnly={!isOwner} value={title} onChange={event => { setTitle(event.target.value); markDirty(); }} placeholder={t('editor.storyTitle')} className="w-full px-3 py-2 rounded-xl text-sm outline-none font-medium" style={{ background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--foreground)' }} />
              <div className="space-y-1">
                <label htmlFor="story-language" className="block text-xs font-semibold">{t('editor.storyLanguage')}</label>
                <div
                  className="group relative"
                  title={t('editor.languageTaggingUnavailable')}
                >
                  <select
                    id="story-language"
                    value="en-US"
                    disabled
                    aria-describedby="story-language-tooltip"
                    className="w-full cursor-not-allowed rounded-xl px-3 py-2 text-sm opacity-70"
                    style={{ background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--foreground)' }}
                  >
                    {LANGUAGE_OPTIONS.map(({ value, label, flag }) => (
                      <option key={value} value={value}>{flag} {label}</option>
                    ))}
                  </select>
                  <span
                    id="story-language-tooltip"
                    role="tooltip"
                    className="pointer-events-none invisible absolute left-0 top-full z-10 mt-1 rounded-md px-2 py-1 text-xs opacity-0 transition-opacity group-hover:visible group-hover:opacity-100"
                    style={{ background: 'var(--foreground)', color: 'var(--background)' }}
                  >
                    {t('editor.languageTaggingUnavailable')}
                  </span>
                </div>
              </div>
              <label htmlFor="story-description" className="block text-xs font-semibold">{t('profile.description')}</label>
              <textarea id="story-description" readOnly={!isOwner} value={description} onChange={event => updateDescription(event.target.value)} aria-describedby="story-description-limit" placeholder={t('editor.storyDescription')} rows={5} className="w-full resize-y rounded-xl px-3 py-2 text-sm outline-none" style={{ background: 'var(--background)', border: `1px solid ${descriptionAtLimit ? 'var(--danger)' : 'var(--border)'}`, color: 'var(--foreground)' }} />
              <div id="story-description-limit" className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs" style={{ color: descriptionAtLimit ? 'var(--danger)' : 'var(--muted-foreground)' }}>
                <span role={descriptionWasTruncated ? 'alert' : 'status'}>
                  {t(descriptionWasTruncated ? 'editor.descriptionTruncated' : descriptionAtLimit ? 'editor.descriptionLimitReached' : 'editor.descriptionLimit')}
                </span>
                <span>{descriptionLength.toLocaleString()}{t('editor.2000')}</span>
              </div>
              <fieldset disabled={!isOwner} hidden={!isOwner}><div className="relative" ref={tagMenuRef}>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">{t('editor.tags')}</span>
                  {genres.map(name => (
                    <span key={name} className="inline-flex items-center gap-2 rounded-md bg-secondary px-2 py-1 font-medium text-secondary-foreground">
                      {genreLabel(name, t)}
                      <button type="button" onClick={() => deleteTag(name)} aria-label={t('editor.removeTag', { name: genreLabel(name, t) })} className="text-danger">×</button>
                    </span>
                  ))}
                  <button type="button" onClick={() => { setTagMenuOpen(open => !open); setTagError(''); }} aria-expanded={tagMenuOpen} className="rounded-md border border-border px-2 py-1">{t('editor.addTag')}</button>
                </div>
                {tagMenuOpen && <div className="absolute z-10 mt-2 max-h-48 w-48 overflow-y-auto rounded-md border border-border bg-card shadow-sm">
                  {localizedGenreOptions(t).map(option => (
                    <button key={option.id} type="button" onClick={() => chooseTag(option.id)} className={`block w-full px-3 py-2 text-left text-xs hover:bg-muted ${genres.includes(option.name) ? 'opacity-50' : ''}`}>{option.label}</button>
                  ))}
                </div>}
                {tagError && <p role="alert" className="mt-2 text-xs text-danger">{tagError}</p>}
              </div>
              <div className="rounded-xl p-3 space-y-2" style={{ background: 'var(--background)', border: '1px solid var(--border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--foreground)' }}>{t('editor.visibility')}</span>
                  <span className="rounded-full px-2 py-1 text-[10px] font-semibold uppercase" style={{ background: storyStatus === 'published' ? 'var(--success-bg)' : 'var(--surface-yellow)', color: storyStatus === 'published' ? 'var(--success)' : 'var(--foreground)' }}>
                    {t(`common.${storyStatus}`)}
                  </span>
                </div>
                {storyStatus === 'published' && <button type="button" onClick={() => setStoryVisibility('draft')} disabled={accessRevoked || loading || saveStatus === 'saving'} className="w-full rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50" style={{ background: 'var(--muted)', color: 'var(--foreground)' }}>{t('editor.setStoryToDraft')}</button>}
              </div>
              <div className="space-y-2">
                <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseCover} className="sr-only" aria-label={t('editor.uploadCoverImage')} />
                <div className="group relative w-full max-w-56">
                  <button type="button" onClick={() => coverInputRef.current?.click()} disabled={loading || Boolean(loadError)} className="w-full aspect-square overflow-hidden rounded-xl flex flex-col items-center justify-center disabled:opacity-50" style={{ border: displayedCoverUrl ? '1px solid var(--border)' : '2px dashed var(--border)', color: 'var(--muted-foreground)' }} aria-label={t(displayedCoverUrl ? 'editor.changeCover' : 'editor.uploadCover')}>
                    {displayedCoverUrl ? <img src={displayedCoverUrl} alt={t('editor.storyCoverPreview')} className="h-full w-full object-cover" /> : <span className="text-xs">{t('editor.uploadCoverImage')}</span>}
                  </button>
                  {displayedCoverUrl && <button type="button" onClick={clearCover} aria-label={t('editor.removeCoverImage')} title={t('editor.removeCoverImage')} className="pointer-events-none absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md text-lg leading-none text-white opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100" style={{ background: 'rgba(20, 20, 20, 0.8)' }}>×</button>}
                </div>
                <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('editor.jpgPngOrWebp5MbMax')}</p>
                {coverError && <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>{coverError}</p>}
                {hasUnsavedCover && <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('editor.saveTheStoryToKeepThisCover')}</p>}
              </div>
              </fieldset>
              {isOwner && storyId && !accessRevoked && (
                <div className="border-t border-border pt-3">
                  <button type="button" onClick={() => { setDeleteError(''); setDeleteDialogOpen(true); }} className="min-h-11 w-full rounded-lg px-3 text-left text-sm font-medium text-danger hover:bg-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger">{t('editor.deleteStory')}</button>
                </div>
              )}
            </section>
            {isOwner && storyId && <CollaborationPanel key={storyId} storyId={storyId} />}

            <section className="rounded-2xl overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
                <p className="text-xs font-semibold" style={{ color: 'var(--muted-foreground)' }}>{t('editor.chapters')}</p>
                <button type="button" onClick={addChapter} disabled={accessRevoked || loading || Boolean(loadError)} aria-label={t('editor.addChapter')} className="w-6 h-6 rounded flex items-center justify-center disabled:opacity-50" style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>+</button>
              </div>
              {loading && <p className="px-4 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('editor.loadingChapters')}</p>}
              {!loading && !loadError && sortedChapters.length === 0 && <p className="px-4 py-3 text-xs" style={{ color: 'var(--muted-foreground)' }}>{t('editor.noChaptersYetClickToAddChapter1')}</p>}
              {!loading && !loadError && sortedChapters.map(chapter => (
                <button key={chapter.id} onClick={() => setActiveChapterId(chapter.id)} className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-xs" style={{ background: chapter.id === activeChapterId ? 'var(--surface-yellow)' : 'transparent', color: 'var(--foreground)', borderBottom: '1px solid var(--border)' }}>
                  <span className="w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold" style={{ background: chapter.id === activeChapterId ? 'var(--primary)' : 'var(--border)', color: chapter.id === activeChapterId ? 'var(--primary-foreground)' : 'var(--muted-foreground)' }}>{chapter.chapterNum}</span>
                  <span className="truncate font-medium">{chapter.title || t('editor.chapterNumber', { count: chapter.chapterNum })}</span>
                  {chapter.audioUrl && <svg role="img" aria-label={t('editor.hasAudioVersion')} className="h-3.5 w-3.5 flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>}
                </button>
              ))}
            </section>
          </aside>

          <main className="lg:col-span-3 min-w-0 space-y-3">
            {!activeChapter && !loading ? <div className="rounded-2xl p-5 text-sm" style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>{t('editor.addAChapterToBeginWriting')}</div> : <>
              <div>
  <input
    type="text"
    value={activeChapter?.title ?? ''}
    disabled={accessRevoked || !activeChapter}
    maxLength={150}
    onChange={event => updateActiveChapter({ title: event.target.value })}
    placeholder={t('editor.chapterTitle')}
    className="w-full px-4 py-3 rounded-xl text-base font-semibold outline-none disabled:opacity-50"
    style={{
      background: 'var(--card)',
      border: '1px solid var(--border)',
      color: 'var(--foreground)',
      fontFamily: 'Fraunces, serif',
    }}
  />
  <div className="flex justify-between mt-1 px-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
    <span>{t('editor.maximum150Characters')}</span>
    <span>{activeChapter?.title?.length ?? 0}{t('editor.150')}</span>
  </div>
</div>
              {isOwner && activeChapter && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-xs" style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
                  <span className="font-semibold">{t('editor.audioVersion')}</span>
                  {activeChapter.audioUrl && (
                    <span className="inline-flex items-center gap-1" style={{ color: 'var(--success)' }}>
                      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M11 5 6 9H2v6h4l5 4V5Z" />
                        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                      </svg>{t('editor.audioUploaded')}</span>
                  )}
                  <input ref={audioInputRef} type="file" accept=".mp3,audio/mpeg" onChange={chooseAudio} className="sr-only" aria-label={t('editor.uploadAudioVersion')} />
                  <button type="button" onClick={() => audioInputRef.current?.click()} disabled={audioUploading || accessRevoked || activeChapter.isTemporary} className="rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50" style={{ background: 'var(--muted)', color: 'var(--foreground)' }}>
                    {audioUploading ? t('editor.uploading') : t(activeChapter.audioUrl ? 'editor.replaceAudio' : 'editor.uploadAudio')}
                  </button>
                  {activeChapter.isTemporary && <span style={{ color: 'var(--muted-foreground)' }}>{t('editor.saveThisChapterFirstToAddAudio')}</span>}
                  <span style={{ color: 'var(--muted-foreground)' }}>{t('editor.mp32MbMax')}</span>
                  {audioError?.chapterId === activeChapterId && <p role="alert" className="w-full" style={{ color: 'var(--danger)' }}>{audioError.message}</p>}
                </div>
              )}
              {!showPreview && <div className="flex items-center gap-1 px-3 py-2 rounded-xl flex-wrap" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <input ref={chapterImageInputRef} type="file" accept="image/png,image/jpeg,image/webp" aria-label={t('editor.chooseChapterImage')} className="hidden" onChange={uploadChapterImage} />
                <button type="button" disabled={accessRevoked || loading || !activeChapter || imageUploading} onMouseDown={event => event.preventDefault()} onClick={beginImageInsertion} className="px-2.5 py-1 rounded-lg text-xs disabled:opacity-50" style={{ background: 'var(--muted)', color: 'var(--foreground)' }}>{imageUploading ? t('editor.uploading') : t('editor.insertImage')}</button>
                {selectedImage && editorRef.current?.contains(selectedImage) && <button type="button" disabled={accessRevoked || imageUploading} onMouseDown={event => event.preventDefault()} onClick={removeChapterImage} className="px-2.5 py-1 rounded-lg text-xs disabled:opacity-50" style={{ background: 'var(--muted)', color: 'var(--foreground)' }}>{t('editor.removeImage')}</button>}
                {TOOLBAR_ACTIONS.map(([label, type, arg]) => <button key={label} title={type === 'pageBreak' ? t('editor.pageBreak') : undefined} aria-label={type === 'pageBreak' ? t('editor.pageBreak') : undefined} onMouseDown={event => { event.preventDefault(); if (type === 'pageBreak') { insertEditorPageBreak(editorRef.current); syncEditorContent(); } else if (type === 'block') toggleBlockFormat(arg); else applyFormat(arg); }} className="px-2.5 py-1 rounded-lg text-xs" style={{ background: 'var(--muted)', color: 'var(--foreground)' }}>{type === 'pageBreak' ? t('editor.pageBreak') : label}</button>)}
                {[[t('editor.textColor'), "color"], [t('editor.highlight'), "highlight"], [t('editor.font'), "font"]].map(([label, menu]) => (
                  <div key={menu} className="relative">
                    <button type="button" aria-label={label} aria-expanded={formatMenu === menu} onMouseDown={event => event.preventDefault()} onClick={() => setFormatMenu(current => current === menu ? null : menu)} className="px-2.5 py-1 rounded-lg text-xs" style={{ background: 'var(--muted)', color: 'var(--foreground)' }}>{label}{t('editor.text')}</button>
                    {formatMenu === menu && <div className="absolute top-full left-0 z-30 mt-1 p-2 rounded-lg shadow-lg flex flex-wrap gap-1 min-w-36 max-w-56" style={{ background: 'var(--background)', border: '1px solid var(--border)' }}>
                      {(menu === 'color' ? TEXT_COLORS : menu === 'highlight' ? HIGHLIGHT_COLORS : FONT_OPTIONS).map(([name, value]) => {
                        const displayName = menu === 'font' ? name : t(name)
                        return (
                        <button key={name} type="button" title={displayName} aria-label={`${label}: ${displayName}`} onMouseDown={event => { event.preventDefault(); applyFormat(menu === 'color' ? 'foreColor' : menu === 'highlight' ? 'hiliteColor' : 'fontName', value); setFormatMenu(null); }} className="rounded px-2 py-1 text-xs border" style={{ borderColor: 'var(--border)', background: menu === 'highlight' && value !== 'transparent' ? value : 'var(--card)', color: menu === 'color' ? value : 'var(--foreground)', fontFamily: menu === 'font' ? value : undefined }}>{menu === 'font' ? displayName : menu === 'color' ? `● ${displayName}` : displayName}</button>
                        )
                      })}
                    </div>}
                  </div>
                ))}
              </div>}
              {imageError && <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{imageError}</p>}
              {imageUploading && <p role="status" className="text-xs">{t('editor.uploadingImage')}</p>}
              {showPreview ? <div className="rounded-2xl p-5 min-h-96" style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--foreground)' }}><h2 className="text-lg font-semibold mb-4" style={{ fontFamily: 'Fraunces, serif' }}>{activeChapter?.title}</h2><div className="text-sm leading-relaxed [&_img]:block [&_img]:max-w-full [&_img]:h-auto [&_img]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_hr]:block [&_hr]:border-t-2 [&_hr]:border-dashed [&_hr]:border-gray-400 [&_hr]:my-6" dangerouslySetInnerHTML={{ __html: activeChapter?.content ?? '' }} /></div> :
                <div key={activeChapterId} data-placeholder={t('editor.writingPlaceholder')} contentEditable={!accessRevoked} suppressContentEditableWarning ref={editorRef} onCompositionStart={() => { composingRef.current = true; }} onCompositionEnd={() => { composingRef.current = false; syncEditorContent(); }} onInput={syncEditorContent} onClick={selectChapterImage} className="w-full rounded-2xl p-5 text-sm outline-none min-h-96 [&_img]:block [&_img]:max-w-full [&_img]:h-auto [&_img]:my-4 [&:empty:before]:content-[attr(data-placeholder)] [&:empty:before]:text-muted-foreground [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6" style={{ background: 'var(--card)', border: '1.5px solid var(--border)', color: 'var(--foreground)', lineHeight: 1.8, fontFamily: 'Outfit, sans-serif' }} />}
              <div className="flex justify-between text-xs" style={{ color: 'var(--muted-foreground)' }}><span>{t('editor.wordCount', { count: wordCount })}</span><span>{t('editor.characterCount', { count: getPlainText(activeChapter?.content).length })}</span></div>
            </>}
          </main>

        </div>
      </div>
      {deleteDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 py-4">
          <div ref={deleteDialogRef} role="dialog" aria-modal="true" aria-labelledby="delete-story-title" aria-describedby="delete-story-description" aria-busy={deletingStory} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-card p-5 shadow-lg sm:p-6">
            <h2 id="delete-story-title" className="text-xl font-semibold" style={{ fontFamily: 'Fraunces, serif' }}>{t('editor.deleteStory2')}</h2>
            <p id="delete-story-description" className="mt-2 break-words text-sm text-muted-foreground">{t('editor.delete')}{title}{t('editor.andItsChaptersThisCannotBeUndone')}</p>
            {deleteError && <p role="alert" className="mt-3 text-sm text-danger">{deleteError}</p>}
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button ref={deleteCancelRef} type="button" disabled={deletingStory} onClick={() => setDeleteDialogOpen(false)} className="min-h-11 w-full rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60 sm:w-auto">{t('common.cancel')}</button>
              <button type="button" disabled={deletingStory} onClick={deleteStory} className="min-h-11 w-full rounded-lg bg-danger px-4 text-sm font-semibold text-background hover:opacity-90 disabled:opacity-60 sm:w-auto">{deletingStory ? t('common.deleting') : t('editor.deleteStory')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
