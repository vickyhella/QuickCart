import { getEnvironmentVariable } from './environment-config'

const RESEND_API = 'https://api.resend.com'
const REQUEST_TIMEOUT_MS = 5000

function getResendConfig(env) {
  const apiKey = getEnvironmentVariable('RESEND_API_KEY', env)
  const segmentId = getEnvironmentVariable('RESEND_SEGMENT_ID', env)
  if (!apiKey || !segmentId) return null
  return { apiKey, segmentId }
}

async function callResend({ apiKey, path, method = 'POST', body, fetchImpl }) {
  const response = await fetchImpl(`${RESEND_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  return { response, data, text }
}

function resendError(action, result) {
  return new Error(`Resend contact ${action} failed (${result.response.status}): ${result.text}`)
}

function contactPath(email) {
  return `/contacts/${encodeURIComponent(email)}`
}

async function addToSegment({ apiKey, segmentId, email, fetchImpl }) {
  const result = await callResend({
    apiKey,
    path: `${contactPath(email)}/segments/${encodeURIComponent(segmentId)}`,
    fetchImpl,
  })
  if (result.response.ok || result.response.status === 409) return
  throw resendError('segment add', result)
}

/**
 * Create or update a marketing contact. Existing contacts keep their unsubscribe
 * state unless the website subscriber explicitly re-consents.
 */
export async function syncNewsletterContact(email, {
  status = 'active',
  resubscribe = false,
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const config = getResendConfig(env)
  if (!config) return { synced: false, reason: 'not-configured' }

  const normalized = String(email || '').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(normalized) || normalized.length > 254) {
    return { synced: false, reason: 'invalid-email' }
  }

  const lookup = await callResend({
    apiKey: config.apiKey,
    path: contactPath(normalized),
    method: 'GET',
    fetchImpl,
  })

  if (lookup.response.ok) {
    if (resubscribe) {
      const update = await callResend({
        apiKey: config.apiKey,
        path: contactPath(normalized),
        method: 'PATCH',
        body: { unsubscribed: false },
        fetchImpl,
      })
      if (!update.response.ok) throw resendError('resubscribe', update)
    } else if (status !== 'active') {
      const update = await callResend({
        apiKey: config.apiKey,
        path: contactPath(normalized),
        method: 'PATCH',
        body: { unsubscribed: true },
        fetchImpl,
      })
      if (!update.response.ok) throw resendError('unsubscribe', update)
    }
    await addToSegment({ apiKey: config.apiKey, segmentId: config.segmentId, email: normalized, fetchImpl })
    return { synced: true, action: 'updated' }
  }

  if (lookup.response.status !== 404) throw resendError('lookup', lookup)

  const create = await callResend({
    apiKey: config.apiKey,
    path: '/contacts',
    body: {
      email: normalized,
      unsubscribed: status !== 'active',
      segments: [{ id: config.segmentId }],
    },
    fetchImpl,
  })
  if (create.response.ok) return { synced: true, action: 'created' }

  // Another request may have created the contact between lookup and create.
  if (create.response.status === 409) {
    if (resubscribe) {
      const update = await callResend({
        apiKey: config.apiKey,
        path: contactPath(normalized),
        method: 'PATCH',
        body: { unsubscribed: false },
        fetchImpl,
      })
      if (!update.response.ok) throw resendError('resubscribe', update)
    }
    await addToSegment({ apiKey: config.apiKey, segmentId: config.segmentId, email: normalized, fetchImpl })
    return { synced: true, action: 'updated' }
  }

  throw resendError('create', create)
}
