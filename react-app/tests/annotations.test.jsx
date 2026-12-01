// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../src/i18n/index.js'
import i18n from '../src/i18n/index.js'
import AnnotatedChapter from '../src/components/AnnotatedChapter.jsx'

const annotation = { annotationId: 7, startPosition: 0, endPosition: 5,
  comment: 'Original note', username: 'reader', canDelete: true }
let deleteRequest
let finishDelete

beforeEach(async () => {
  await i18n.changeLanguage('en-US')
  deleteRequest = undefined
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    deleteRequest = { url, options }
    return new Promise((resolve) => { finishDelete = resolve })
  }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function openAnnotation(canDelete) {
  fetch.mockImplementationOnce(async () => Response.json({
    success: true, annotations: [{ ...annotation, canDelete }],
  }))
  const view = render(<AnnotatedChapter chapterId={3} blocks={[{ tag: 'p', text: 'Hello world' }]} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Hello' }))
  await screen.findByText('Original note')
  return view
}

it('deletes permitted annotations through the endpoint and removes their highlights', async () => {
  const view = await openAnnotation(true)
  fireEvent.click(screen.getByRole('button', { name: 'Delete annotation by reader' }))
  expect(window.confirm).toHaveBeenCalledWith('Delete this annotation?')
  expect(deleteRequest.url).toBe('backend/DeleteAnnotation.php')
  expect(deleteRequest.options).toMatchObject({
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotationId: 7 }),
  })
  expect(screen.getByRole('button', { name: 'Delete annotation by reader' }).disabled).toBe(true)
  expect(view.container.querySelector('mark')).toBeTruthy()
  await act(async () => finishDelete(Response.json({ success: true })))
  await waitFor(() => expect(view.container.querySelector('mark')).toBeNull())
  expect(screen.queryByText('Original note')).toBeNull()
  expect(screen.queryByRole('region', { name: 'Annotations' })).toBeNull()
})

it.each([false, undefined])('hides deletion when canDelete is %s', async (permission) => {
  await openAnnotation(permission)
  expect(screen.queryByRole('button', { name: /Delete annotation/ })).toBeNull()
})

it('keeps the annotation when confirmation is cancelled', async () => {
  await openAnnotation(true)
  window.confirm.mockReturnValue(false)
  fireEvent.click(screen.getByRole('button', { name: 'Delete annotation by reader' }))
  expect(deleteRequest).toBeUndefined()
  expect(screen.getByText('Original note')).toBeTruthy()
})

it('shows a server rejection and allows retry without removing the annotation', async () => {
  const view = await openAnnotation(true)
  fireEvent.click(screen.getByRole('button', { name: 'Delete annotation by reader' }))
  await act(async () => finishDelete(Response.json(
    { success: false, error: 'Permission denied' }, { status: 403 },
  )))
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Permission denied')
  expect(screen.getByText('Original note')).toBeTruthy()
  expect(view.container.querySelector('mark')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Delete annotation by reader' }).disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Delete annotation by reader' }))
  expect(screen.queryByRole('alert')).toBeNull()
  await act(async () => finishDelete(Response.json({ success: true })))
  await waitFor(() => expect(view.container.querySelector('mark')).toBeNull())
})
