export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Resolves with the promise's value, but never sooner than minMs, so loading states don't flicker.
export async function withMinDelay(promise, minMs = 500) {
  const [result] = await Promise.all([promise, sleep(minMs)])
  return result
}