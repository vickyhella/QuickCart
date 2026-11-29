import { createHmac, timingSafeEqual } from 'node:crypto'

const SIGNATURE_TOLERANCE_SECONDS = 300

function headerValue(headers, name) {
  if (typeof headers?.get === 'function') return headers.get(name)
  return headers?.[name]
}

/**
 * Verify a Svix-signed webhook from Resend using the raw request body.
 * https://docs.svix.com/receiving/verifying-payloads/how-manual
 */
export function verifyResendWebhook({ payload, headers, secret, now = Date.now() }) {
  const id = headerValue(headers, 'svix-id')
  const timestamp = headerValue(headers, 'svix-timestamp')
  const signature = headerValue(headers, 'svix-signature')
  if (!id || !timestamp || !signature || !secret) return false

  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || Math.abs(Math.floor(now / 1000) - seconds) > SIGNATURE_TOLERANCE_SECONDS) return false

  const key = Buffer.from(secret.startsWith('whsec_') ? secret.slice(6) : secret, 'base64')
  const expected = Buffer.from(createHmac('sha256', key).update(`${id}.${timestamp}.${payload}`).digest('base64'))
  return String(signature).split(' ').some((part) => {
    const [version, value] = part.split(',')
    if (version !== 'v1' || !value) return false
    const actual = Buffer.from(value)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  })
}

export function getNewsletterStatusUpdate(event) {
  if (!event || !['contact.updated', 'contact.deleted'].includes(event.type)) return null
  const email = String(event.data?.email || '').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return null

  if (event.type === 'contact.deleted') return { email, status: 'unsubscribed' }
  if (typeof event.data?.unsubscribed !== 'boolean') return null
  return { email, status: event.data.unsubscribed ? 'unsubscribed' : 'active' }
}
