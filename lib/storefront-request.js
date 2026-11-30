const pending = new Map()

async function loadJSON(url, cache) {
  const response = await fetch(url, { cache })
  if (!response.ok) throw new Error('Could not load storefront data')
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    // A stale copy cached before a deploy can hold a corrupt body (double gzip).
    const error = new Error('Could not parse storefront data')
    error.retryable = true
    throw error
  }
}

// Coalesce simultaneous mounts; normal requests can reuse the browser's short private cache.
export function fetchStorefrontJSON(url, refresh = false) {
  const key = `${url}:${Boolean(refresh)}`
  if (!pending.has(key)) {
    pending.set(key, loadJSON(url, refresh ? 'reload' : 'default')
      // Retry once while bypassing the HTTP cache so visitors recover without a hard refresh.
      .catch((error) => (error.retryable ? loadJSON(url, 'reload') : Promise.reject(error)))
      .finally(() => pending.delete(key)))
  }
  return pending.get(key)
}
