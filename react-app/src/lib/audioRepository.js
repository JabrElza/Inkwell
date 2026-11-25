export const audioFileTypes = ['audio/mpeg', 'audio/mp3']
export const maxAudioBytes = 2 * 1024 * 1024

// Sends the chosen .mp3 to the server and resolves to the URL of the saved audio.
export async function uploadChapterAudio(chapterId, file) {
  const body = new FormData()
  body.append('chapterId', String(chapterId))
  body.append('audio', file)

  const response = await fetch('backend/UploadChapterAudio.php', {
    method: 'POST',
    credentials: 'include',
    body,
  })
  const data = await response.json().catch(() => ({}))

  if (response.status === 413) {
    throw new Error('Audio file is too large for the server. Try compressing the audio to make it smaller (2 MB or less).')
  }

  if (!response.ok || data.success !== true || typeof data.audioUrl !== 'string') {
    throw new Error(data.error || 'Unable to upload audio')
  }

  return data.audioUrl
}