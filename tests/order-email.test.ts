import assert from 'node:assert/strict'
import test from 'node:test'
import { buildOrderEmail, buildOwnerOrderEmail, getOrderEmailEvents, getOwnerNotificationRecipients, sendOrderEmail, sendOwnerOrderNotification } from '../lib/order-email.js'

const order = {
  orderNumber: 'GN-ABC123',
  customerEmail: 'buyer@example.com',
  paymentStatus: 'paid',
  fulfillmentStatus: 'shipped',
  trackingNumber: 'TRACK-123',
  trackingUrl: 'https://carrier.example/track?id=123&from=shop',
  shippingAddress: { fullName: 'A <Buyer>' },
  items: [{ title: 'Nails & Roses', variant: 'Medium', quantity: 2 }],
}

const resendEnv = {
  NODE_ENV: 'production',
  QUICKCART_ENVIRONMENT: 'production',
  RESEND_API_KEY: 'test-key',
  ORDER_EMAIL_FROM: 'Ginny Nana <orders@example.com>',
  ORDER_NOTIFICATION_EMAIL: 'owner@example.com',
  NEXT_PUBLIC_SITE_URL: 'https://ginnynana.com',
} as const

test('order email events fire only on paid or shipment changes', () => {
  assert.deepEqual(getOrderEmailEvents(order, undefined), [])
  assert.deepEqual(getOrderEmailEvents(order, { ...order, paymentStatus: 'pending', fulfillmentStatus: 'unfulfilled' }), ['confirmation', 'shipment'])
  assert.deepEqual(getOrderEmailEvents(order, { ...order, paymentStatus: 'paid', fulfillmentStatus: 'shipped' }), [])
  assert.deepEqual(getOrderEmailEvents(order, { ...order, trackingNumber: 'TRACK-OLD' }), ['shipment'])
})

test('customer email content escapes user data and includes a clickable tracking URL', () => {
  const email = buildOrderEmail(order, 'shipment', 'https://ginnynana.com/')
  assert.match(email.subject, /has shipped/)
  assert.match(email.html, /A &lt;Buyer&gt;/)
  assert.match(email.html, /Nails &amp; Roses/)
  assert.match(email.html, /href="https:\/\/carrier\.example\/track\?id=123&amp;from=shop"/)
  assert.match(email.text, /https:\/\/carrier\.example\/track\?id=123&from=shop/)
})

test('Resend request is skipped until configured and posts to the transaction API when configured', async () => {
  const unconfigured = await sendOrderEmail(order, 'confirmation', { env: { NODE_ENV: 'production' } })
  assert.deepEqual(unconfigured, { sent: false, reason: 'not-configured' })

  let request
  const result = await sendOrderEmail(order, 'confirmation', {
    env: {
      NODE_ENV: 'production',
      QUICKCART_ENVIRONMENT: 'production',
      RESEND_API_KEY: 'test-key',
      ORDER_EMAIL_FROM: 'Ginny Nana <orders@example.com>',
      ORDER_NOTIFICATION_EMAIL: 'owner@example.com',
      NEXT_PUBLIC_SITE_URL: 'https://ginnynana.com',
    },
    fetchImpl: async (url, options) => {
      request = { url, options }
      return new Response(null, { status: 200 })
    },
  })
  assert.deepEqual(result, { sent: true })
  assert.equal(request.url, 'https://api.resend.com/emails')
  assert.equal(request.options.headers.Authorization, 'Bearer test-key')
  assert.equal(JSON.parse(request.options.body).to[0], order.customerEmail)
  assert.equal(JSON.parse(request.options.body).reply_to, 'owner@example.com')
  assert.equal(request.options.headers['Idempotency-Key'], 'quickcart/order-GN-ABC123/confirmation')
})

test('retries transient Resend failures with the same idempotency key', async () => {
  const requests: any[] = []
  const result = await sendOrderEmail(order, 'confirmation', {
    env: resendEnv,
    retryDelayMs: 0,
    fetchImpl: async (url, options) => {
      requests.push({ url, options })
      return requests.length === 1
        ? new Response('service unavailable', { status: 503 })
        : new Response(null, { status: 200 })
    },
  })
  assert.deepEqual(result, { sent: true })
  assert.equal(requests.length, 2)
  assert.equal(requests[0].options.headers['Idempotency-Key'], requests[1].options.headers['Idempotency-Key'])
})

test('does not retry non-retryable Resend errors', async () => {
  let calls = 0
  await assert.rejects(
    sendOrderEmail(order, 'confirmation', {
      env: resendEnv,
      retryDelayMs: 0,
      fetchImpl: async () => {
        calls += 1
        return new Response('invalid API key', { status: 401 })
      },
    }),
    /Resend email failed \(401\)/,
  )
  assert.equal(calls, 1)
})

const ownerOrder = {
  id: 42,
  orderNumber: 'GN-ABC123',
  customerEmail: 'buyer@example.com',
  currency: 'USD',
  total: 123.45,
  paymentProvider: 'paypal',
  customerNote: '<script>alert(1)</script>',
  shippingAddress: {
    fullName: 'A <Buyer>',
    phone: '+1 555 0100',
    address1: '1 Main St',
    address2: '',
    city: 'Boston',
    state: 'MA',
    postalCode: '02108',
    country: 'US',
  },
  items: [{ title: 'Nails & Roses', variant: 'Medium', sku: 'SKU-1', quantity: 2, unitPrice: 61.72 }],
}

test('owner notification recipients support multiple addresses and stay optional', () => {
  assert.deepEqual(
    getOwnerNotificationRecipients({ NODE_ENV: 'production', QUICKCART_ENVIRONMENT: 'production', ORDER_NOTIFICATION_EMAIL: 'owner@example.com, second@example.com' }),
    ['owner@example.com', 'second@example.com'],
  )
  assert.deepEqual(getOwnerNotificationRecipients({ NODE_ENV: 'production', QUICKCART_ENVIRONMENT: 'production' }), [])
})

test('owner notification includes paid order details and escapes customer data', () => {
  const email = buildOwnerOrderEmail(ownerOrder, 'https://ginnynana.com/')
  assert.match(email.subject, /New paid order GN-ABC123/)
  assert.match(email.text, /Total: \$123\.45/)
  assert.match(email.text, /buyer@example\.com/)
  assert.match(email.text, /Nails & Roses \(Medium, SKU SKU-1\) × 2/)
  assert.match(email.html, /A &lt;Buyer&gt;/)
  assert.match(email.html, /Nails &amp; Roses/)
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.match(email.html, /https:\/\/ginnynana\.com\/admin\/collections\/orders\/42/)
})

test('owner notification is skipped until configured and replies to the customer when sent', async () => {
  const skipped = await sendOwnerOrderNotification(ownerOrder, { env: { NODE_ENV: 'production', QUICKCART_ENVIRONMENT: 'production' } })
  assert.deepEqual(skipped, { sent: false, reason: 'not-configured' })

  let request
  const result = await sendOwnerOrderNotification(ownerOrder, {
    env: {
      NODE_ENV: 'production',
      QUICKCART_ENVIRONMENT: 'production',
      RESEND_API_KEY: 'test-key',
      ORDER_EMAIL_FROM: 'Ginny Nana <orders@example.com>',
      ORDER_NOTIFICATION_EMAIL: 'owner@example.com',
      NEXT_PUBLIC_SITE_URL: 'https://ginnynana.com',
    },
    fetchImpl: async (url, options) => {
      request = { url, options }
      return new Response(null, { status: 200 })
    },
  })
  assert.deepEqual(result, { sent: true })
  const body = JSON.parse(request.options.body)
  assert.deepEqual(body.to, ['owner@example.com'])
  assert.equal(body.reply_to, ownerOrder.customerEmail)
  assert.match(body.subject, /New paid order/)
  assert.equal(request.options.headers['Idempotency-Key'], 'quickcart/order-GN-ABC123/owner')
})

test('explicit notification recipients override the environment list', async () => {
  let request
  const result = await sendOwnerOrderNotification(ownerOrder, {
    env: resendEnv,
    recipients: ['ops@example.com'],
    fetchImpl: async (url, options) => {
      request = { url, options }
      return new Response(null, { status: 200 })
    },
  })
  assert.deepEqual(result, { sent: true })
  assert.deepEqual(JSON.parse(request.options.body).to, ['ops@example.com'])
})
