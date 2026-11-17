export async function getComments(storyId) {
  const query = new URLSearchParams({ storyId: String(storyId) })
  const response = await fetch(`backend/GetComments.php?${query}`, {
    credentials: 'include',
  })
  const data = await response.json()

  if (!response.ok || data.success !== true || !Array.isArray(data.comments)) {
    throw new Error(data.error || 'Unable to load comments')
  }

  return data.comments
}

export async function postComment(storyId, commentText) {
  const response = await fetch('backend/CreateComment.php', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storyId: Number(storyId), commentText }),
  })
  const data = await response.json()

  if (!response.ok || data.success !== true || !data.comment) {
    throw new Error(data.error || 'Unable to post comment')
  }

  return data.comment
}

export async function deleteComment(commentId) {
  const response = await fetch('backend/DeleteComment.php', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commentId: Number(commentId) }),
  })
  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to delete comment')
  }
}
