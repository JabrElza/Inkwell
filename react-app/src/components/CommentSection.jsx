import { useEffect, useState } from 'react'
import { getComments, postComment } from '../lib/commentRepository.js'

export default function CommentSection({ storyId }) {
  const [comments, setComments] = useState([])
  const [listStatus, setListStatus] = useState('loading')
  const [text, setText] = useState('')
  const [postStatus, setPostStatus] = useState('idle')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    let active = true

    async function loadComments() {
      setListStatus('loading')
      try {
        const result = await getComments(storyId)
        if (!active) return
        setComments(result)
        setListStatus('ready')
      } catch {
        if (active) setListStatus('error')
      }
    }

    loadComments()
    return () => { active = false }
  }, [storyId])

  async function handlePost() {
    if (text.trim() === '') {
      setFormError('Comment cannot be empty. Please write something before posting.')
      return
    }

    setPostStatus('posting')
    setFormError('')
    try {
      const comment = await postComment(storyId, text.trim())
      setComments((current) => [comment, ...current])
      setText('')
    } catch (error) {
      setFormError(error.message || 'Unable to post comment')
    } finally {
      setPostStatus('idle')
    }
  }

  return (
    <section className="mt-8" aria-label="Comments">
      <h2 className="text-lg">Comments</h2>

      <div className="mt-3 space-y-2">
        <label htmlFor="comment-input" className="sr-only">Write a comment</label>
        <textarea
          id="comment-input"
          value={text}
          onChange={(e) => { setText(e.target.value); setFormError('') }}
          rows={3}
          placeholder="Write a comment…"
          className="w-full rounded-xl border border-border bg-card p-3 text-sm outline-none"
        />
        {formError && <p className="text-sm text-red-600" role="alert">{formError}</p>}
        <button
          type="button"
          onClick={handlePost}
          disabled={postStatus === 'posting'}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {postStatus === 'posting' ? 'Posting…' : 'Post'}
        </button>
      </div>

      <div className="mt-5 space-y-3">
        {listStatus === 'loading' && <p className="text-sm text-muted-foreground">Loading comments…</p>}
        {listStatus === 'error' && <p className="text-sm text-muted-foreground" role="alert">Comments could not be loaded.</p>}
        {listStatus === 'ready' && comments.length === 0 && (
          <p className="text-sm text-muted-foreground">No comments yet. Be the first to comment.</p>
        )}
        {comments.map((comment) => (
          <article key={comment.commentId} className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm font-semibold">{comment.username}</p>
            <p className="mt-1 break-words text-sm">{comment.commentText}</p>
          </article>
        ))}
      </div>
    </section>
  )
}