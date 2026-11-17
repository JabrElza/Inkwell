async function readJson(response) {
  try {
    return await response.json()
  } catch {
    return {}
  }
}

export async function getAnnotations(chapterId) {
  const query = new URLSearchParams({ chapterId: String(chapterId) })
  const response = await fetch(`backend/GetAnnotations.php?${query}`, {
    credentials: 'include',
  })
  const data = await readJson(response)

  if (!response.ok || data.success !== true || !Array.isArray(data.annotations)) {
    throw new Error(data.error || 'Unable to load annotations')
  }

  return data.annotations
}

export async function postAnnotation(chapterId, startPosition, endPosition, comment) {
  const response = await fetch('backend/CreateAnnotation.php', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chapterId: Number(chapterId), startPosition, endPosition, comment }),
  })
  const data = await readJson(response)

  if (!response.ok || data.success !== true || !data.annotation) {
    throw new Error(data.error || 'Unable to post annotation')
  }

  return data.annotation
}

export async function deleteAnnotation(annotationId) {
  const response = await fetch('backend/DeleteAnnotation.php', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ annotationId: Number(annotationId) }),
  })
  const data = await readJson(response)
  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to delete annotation')
  }
}
