import assert from 'node:assert/strict'
import test from 'node:test'
import { syncNewsletterContact } from '../lib/resend-contacts.js'

const env = {
  NODE_ENV: 'production',
  QUICKCART_ENVIRONMENT: 'production',
  RESEND_API_KEY: 're_test',
  RESEND_SEGMENT_ID: 'seg_123',
} as const

const response = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

test('newsletter contact sync is skipped until the segment is configured', async () => {
  let calls = 0
  const result = await syncNewsletterContact('buyer@example.com', {
    env: { NODE_ENV: 'production', QUICKCART_ENVIRONMENT: 'production', RESEND_API_KEY: 're_test' },
    fetchImpl: async () => {
      calls += 1
      return response(200)
    },
  })
  assert.deepEqual(result, { synced: false, reason: 'not-configured' })
  assert.equal(calls, 0)
})

test('existing active contacts are added to the newsletter segment without changing unsubscribe state', async () => {
  const calls: any[] = []
  const result = await syncNewsletterContact('buyer@example.com', {
    env,
    fetchImpl: async (url, options) => {
      calls.push({ url, options })
      return response(200)
    },
  })
  assert.deepEqual(result, { synced: true, action: 'updated' })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].options.method, 'GET')
  assert.equal(calls[1].options.method, 'POST')
  assert.match(calls[1].url, /\/contacts\/buyer%40example\.com\/segments\/seg_123$/)
})

test('new subscribers are created subscribed and added to the segment', async () => {
  const calls: any[] = []
  const result = await syncNewsletterContact('new@example.com', {
    env,
    fetchImpl: async (url, options) => {
      calls.push({ url, options })
      return options.method === 'GET' ? response(404, { message: 'not found' }) : response(200, { id: 'contact_1' })
    },
  })
  assert.deepEqual(result, { synced: true, action: 'created' })
  assert.equal(calls.length, 2)
  const body = JSON.parse(calls[1].options.body)
  assert.equal(body.email, 'new@example.com')
  assert.equal(body.unsubscribed, false)
  assert.deepEqual(body.segments, [{ id: 'seg_123' }])
})

test('explicit resubscribe clears the Resend unsubscribe flag', async () => {
  const calls: any[] = []
  const result = await syncNewsletterContact('returning@example.com', {
    env,
    resubscribe: true,
    fetchImpl: async (url, options) => {
      calls.push({ url, options })
      return response(200)
    },
  })
  assert.deepEqual(result, { synced: true, action: 'updated' })
  assert.equal(calls[1].options.method, 'PATCH')
  assert.deepEqual(JSON.parse(calls[1].options.body), { unsubscribed: false })
})
