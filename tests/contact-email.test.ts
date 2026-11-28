import assert from 'node:assert/strict'
import test from 'node:test'
import { buildContactNotificationEmail, sendContactNotification } from '../lib/order-email.js'

const contactMessage = {
  id: 'cm_123',
  name: 'A <Buyer>',
  email: 'buyer@example.com',
  subject: 'Question about order\r\nBcc: evil@example.com',
  message: '<script>alert(1)</script>\nPlease check my order.',
}

const resendEnv = {
  NODE_ENV: 'production',
  QUICKCART_ENVIRONMENT: 'production',
  RESEND_API_KEY: 'test-key',
  ORDER_EMAIL_FROM: 'Ginny Nana <orders@example.com>',
  ORDER_NOTIFICATION_EMAIL: 'owner@example.com',
  NEXT_PUBLIC_SITE_URL: 'https://ginnynana.com',
} as const

test('contact notification escapes content and keeps the subject on one line', () => {
  const email = buildContactNotificationEmail(contactMessage, 'https://ginnynana.com/')
  assert.equal(email.subject, 'New contact message: Question about order Bcc: evil@example.com')
  assert.ok(!/[\r\n]/.test(email.subject))
  assert.match(email.html, /A &lt;Buyer&gt;/)
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.match(email.html, /https:\/\/ginnynana\.com\/admin\/collections\/contact-messages\/cm_123/)
  assert.match(email.text, /From: A <Buyer> <buyer@example\.com>/)
})

test('contact notification is skipped without a store notification address', async () => {
  const result = await sendContactNotification(contactMessage, {
    env: { NODE_ENV: 'production', QUICKCART_ENVIRONMENT: 'production' },
  })
  assert.deepEqual(result, { sent: false, reason: 'not-configured' })
})

test('contact notification reaches the owner and replies to the sender', async () => {
  let request
  const result = await sendContactNotification(contactMessage, {
    env: resendEnv,
    fetchImpl: async (url, options) => {
      request = { url, options }
      return new Response(null, { status: 200 })
    },
  })
  assert.deepEqual(result, { sent: true })
  const body = JSON.parse(request.options.body)
  assert.deepEqual(body.to, ['owner@example.com'])
  assert.equal(body.reply_to, contactMessage.email)
  assert.equal(request.options.headers['Idempotency-Key'], 'quickcart/contact-cm_123/notification')
  assert.ok(!/[\r\n]/.test(body.subject))
})
