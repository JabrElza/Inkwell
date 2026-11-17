const coverEndpoint = 'backend/StoryCover.php';

async function readCoverResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true) {
    throw new Error(data?.error || data?.message || 'Unable to update the cover image.');
  }
  return data;
}

export async function uploadStoryCover(storyId, file) {
  const form = new FormData();
  form.append('storyId', String(storyId));
  form.append('cover', file);

  const response = await fetch(coverEndpoint, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  const data = await readCoverResponse(response);
  const coverUrl = data.coverUrl ?? data.story?.coverUrl;
  if (!coverUrl) throw new Error('The server did not return a cover image URL.');
  return coverUrl;
}

export async function removeStoryCover(storyId) {
  const query = new URLSearchParams({ storyId: String(storyId) });
  const response = await fetch(`${coverEndpoint}?${query}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  await readCoverResponse(response);
}
