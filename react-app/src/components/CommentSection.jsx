import { useEffect, useState } from 'react'
import { getComments, postComment, deleteComment } from '../lib/commentRepository.js'
import { useTranslation } from 'react-i18next'

export default function CommentSection({ storyId }) {
  const { t } = useTranslation()
  const [comments, setComments] = useState([])
  const [listStatus, setListStatus] = useState('loading')
  const [text, setText] = useState('')
  const [postStatus, setPostStatus] = useState('idle')
  const [formError, setFormError] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')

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
      setFormError(t('commentSection.emptyError'))
      return
    }

    setPostStatus('posting')
    setFormError('')
    try {
      const comment = await postComment(storyId, text.trim())
      setComments((current) => [comment, ...current])
      setText('')
    } catch (error) {
      setFormError(error.message || t('commentSection.postError'))
    } finally {
      setPostStatus('idle')
    }
  }

  async function handleDelete(commentId) {
    if (!window.confirm(t('commentSection.confirmDelete'))) return
    setDeletingId(commentId)
    setDeleteError('')
    try {
      await deleteComment(commentId)
      setComments((current) => current.filter((comment) => comment.commentId !== commentId))
    } catch (error) {
      setDeleteError(error.message || t('commentSection.deleteError'))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="mt-8" aria-label={t('commentSection.comments')}>
      <h2 className="text-lg">{t('commentSection.comments')}</h2>

      <div className="mt-3 space-y-2">
        <label htmlFor="comment-input" className="sr-only">{t('commentSection.writeAComment')}</label>
        <textarea
          id="comment-input"
          value={text}
          onChange={(e) => { setText(e.target.value); setFormError('') }}
          rows={3}
          placeholder={t('commentSection.writeAComment2')}
          className="w-full rounded-xl border border-border bg-card p-3 text-sm outline-none"
        />
        {formError && <p className="text-sm text-red-600" role="alert">{formError}</p>}
        <button
          type="button"
          onClick={handlePost}
          disabled={postStatus === 'posting'}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {postStatus === 'posting' ? t('common.posting') : t('common.post')}
        </button>
      </div>

      {deleteError && <p className="mt-3 text-sm text-red-600" role="alert">{deleteError}</p>}
      <div className="mt-5 space-y-3">
        {listStatus === 'loading' && <p className="text-sm text-muted-foreground">{t('commentSection.loadingComments')}</p>}
        {listStatus === 'error' && <p className="text-sm text-muted-foreground" role="alert">{t('commentSection.commentsCouldNotBeLoaded')}</p>}
        {listStatus === 'ready' && comments.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('commentSection.noCommentsYetBeTheFirstToComment')}</p>
        )}
        {comments.map((comment) => (
          <article key={comment.commentId} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{comment.username}</p>
              {comment.canDelete === true && (
                <button
                  type="button"
                  onClick={() => handleDelete(comment.commentId)}
                  disabled={deletingId !== null}
                  className="rounded-lg border border-border px-3 py-1 text-sm text-red-600 disabled:opacity-50"
                  aria-label={t('commentSection.deleteBy', { username: comment.username })}
                >
                  {deletingId === comment.commentId ? t('common.deleting') : t('common.delete')}
                </button>
              )}
            </div>
            <p className="mt-1 break-words text-sm">{comment.commentText}</p>
          </article>
        ))}
      </div>
    </section>
  )
}