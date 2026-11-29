import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { getNewsletterStatusUpdate, verifyResendWebhook } from '../lib/resend-webhook.js'

const secret = `whsec_${Buffer.from('test-webhook-secret').toString('base64')}`
const now = Date.parse('2026-11-29T00:00:00.000Z')
const id = 'msg_123'
const timestamp = String(Math.floor(now / 1000))
const payload = JSON.stringify({
  type: 'contact.updated',
  data: { email: 'Buyer@Example.com', unsubscribed: true },
})
const signature = `v1,${createHmac('sha256', Buffer.from('test-webhook-secret')).update(`${id}.${timestamp}.${payload}`).digest('base64')}`

test('verifies Svix signatures using the raw payload', () => {
  assert.equal(verifyResendWebhook({ payload, headers: { 'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': signature }, secret, now }), true)
  assert.equal(verifyResendWebhook({ payload: `${payload} `, headers: { 'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': signature }, secret, now }), false)
  assert.equal(verifyResendWebhook({ payload, headers: { 'svix-id': id, 'svix-timestamp': String(Number(timestamp) - 301), 'svix-signature': signature }, secret, now }), false)
})

test('maps contact events to newsletter status changes', () => {
  assert.deepEqual(getNewsletterStatusUpdate({ type: 'contact.updated', data: { email: 'Buyer@Example.com', unsubscribed: true } }), {
    email: 'buyer@example.com',
    status: 'unsubscribed',
  })
  assert.deepEqual(getNewsletterStatusUpdate({ type: 'contact.updated', data: { email: 'buyer@example.com', unsubscribed: false } }), {
    email: 'buyer@example.com',
    status: 'active',
  })
  assert.deepEqual(getNewsletterStatusUpdate({ type: 'contact.deleted', data: { email: 'buyer@example.com' } }), {
    email: 'buyer@example.com',
    status: 'unsubscribed',
  })
  assert.equal(getNewsletterStatusUpdate({ type: 'email.delivered', data: {} }), null)
  assert.equal(getNewsletterStatusUpdate({ type: 'contact.updated', data: { email: 'bad', unsubscribed: true } }), null)
})
