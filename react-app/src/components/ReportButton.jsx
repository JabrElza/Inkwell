import { useEffect, useRef, useState } from 'react'
import { reportMaxLength, submitReport } from '../lib/reportRepository.js'
import { useTranslation } from 'react-i18next'

export default function ReportButton({ storyId, initiallyReported = false, onReported }) {
  const { t } = useTranslation()
  const [reported, setReported] = useState(initiallyReported)
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState('')
  const [showBlankError, setShowBlankError] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const textareaRef = useRef(null)

  const trimmed = content.trim()
  const overBy = content.length - reportMaxLength
  const tooLong = overBy > 0
  const blankError = showBlankError && trimmed.length === 0
  const invalid = tooLong || blankError

  useEffect(() => {
    if (!open) return undefined
    textareaRef.current?.focus()
    function closeOnEscape(event) {
      if (event.key === 'Escape' && !sending) setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open, sending])

  function openDialog() {
    setContent('')
    setShowBlankError(false)
    setSendError('')
    setOpen(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (sending) return
    setSendError('')

    if (trimmed.length === 0) {
      setShowBlankError(true)
      return
    }
    if (tooLong) return

    setSending(true)
    try {
      await submitReport(storyId, trimmed)
      setReported(true)
      setOpen(false)
      onReported?.()
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : t('reportButton.sendError'))
    } finally {
      setSending(false)
    }
  }

  if (reported) {
    return (
      <button
        type="button"
        disabled
        className="ml-auto rounded-md border border-border bg-card px-3 py-2 font-medium text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60"
      >{t('reportButton.reported')}</button>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="ml-auto rounded-md border border-border bg-card px-3 py-2 font-medium text-danger hover:bg-muted"
      >{t('reportButton.reportThisStory')}</button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-dialog-title"
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-sm"
          >
            <h2 id="report-dialog-title" className="text-lg">{t('reportButton.reportThisStory')}</h2>
            <p className="mt-2 leading-6 text-muted-foreground">{t('reportButton.storiesCanBeReportedIfTheirContentsViolate')}</p>

            <form onSubmit={handleSubmit} noValidate>
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                rows={5}
                aria-label={t('reportButton.reasonForReport')}
                aria-invalid={invalid}
                aria-describedby="report-feedback"
                className={`mt-3 w-full rounded-md border bg-background p-3 text-sm ${
                  invalid ? 'border-danger ring-1 ring-danger' : 'border-border'
                }`}
              />

              <div id="report-feedback" className="mt-1 space-y-1 text-xs">
                <p className={tooLong ? 'text-danger' : 'text-muted-foreground'}>
                  {t('reportButton.characterCount', { count: content.length, max: reportMaxLength })}</p>
                {blankError && (
                  <p role="alert" className="text-danger">{t('reportButton.pleaseSpecifyAReasonForYourReport')}</p>
                )}
                {tooLong && (
                  <p role="alert" className="text-danger">{t('reportButton.tooLong', {
                    max: reportMaxLength,
                    over: overBy,
                    noun: t(overBy === 1 ? 'reportButton.character' : 'reportButton.characters'),
                  })}</p>
                )}
                {sendError && (
                  <p role="alert" className="text-danger">{sendError}</p>
                )}
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={sending}
                  className="rounded-md border border-border px-4 py-2 font-medium hover:bg-muted disabled:opacity-60"
                >{t('common.cancel')}</button>
                <button
                  type="submit"
                  disabled={sending}
                  className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {sending ? t('common.sending') : t('reportButton.submit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}