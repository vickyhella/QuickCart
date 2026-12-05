import { getEnvironmentVariable } from './environment-config'

const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]))

const formatMoney = (amount, currency) => {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }).format(Number(amount) || 0)
  } catch {
    return `${currency || 'USD'} ${(Number(amount) || 0).toFixed(2)}`
  }
}

const MAX_SEND_ATTEMPTS = 2
const SEND_TIMEOUT_MS = 4000
const RETRY_DELAY_MS = 500
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

const idempotencyKey = (...parts) => parts
  .map((part) => String(part ?? '').replace(/[^a-zA-Z0-9._:/-]/g, '-'))
  .join('/')
  .slice(0, 256)

function retryDelay(response, fallback) {
  const seconds = Number(response?.headers?.get?.('retry-after'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, 1500) : fallback
}

async function postResendEmail({ apiKey, from, to, email, replyTo, idempotencyKey: key, fetchImpl, retryDelayMs = RETRY_DELAY_MS }) {
  for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt += 1) {
    let response
    try {
      response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...(key ? { 'Idempotency-Key': key } : {}),
        },
        body: JSON.stringify({ from, to, ...email, ...(replyTo ? { reply_to: replyTo } : {}) }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      })
    } catch (error) {
      if (attempt === MAX_SEND_ATTEMPTS) throw error
      await sleep(retryDelayMs)
      continue
    }

    if (response.ok) return
    const body = await response.text()
    const error = new Error(`Resend email failed (${response.status}): ${body}`)
    const concurrentRequest = response.status === 409 && body.includes('concurrent_idempotent_requests')
    if ((!RETRYABLE_STATUS.has(response.status) && !concurrentRequest) || attempt === MAX_SEND_ATTEMPTS) throw error
    await sleep(concurrentRequest ? retryDelayMs : retryDelay(response, retryDelayMs))
  }
}

export function getOrderEmailEvents(doc, previousDoc) {
  if (!previousDoc) return []
  const events = []
  if (doc.paymentStatus === 'paid' && previousDoc.paymentStatus !== 'paid') events.push('confirmation')
  if (doc.fulfillmentStatus === 'shipped' && (
    previousDoc.fulfillmentStatus !== 'shipped' ||
    doc.trackingNumber !== previousDoc.trackingNumber ||
    doc.trackingUrl !== previousDoc.trackingUrl
  )) events.push('shipment')
  return events
}

export function getOwnerNotificationRecipients(env = process.env) {
  const configured = getEnvironmentVariable('ORDER_NOTIFICATION_EMAIL', env)
  return String(configured || '').split(',').map((value) => value.trim()).filter(Boolean)
}

export function buildOrderEmail(order, type, siteURL = 'https://ginnynana.com') {
  const isShipment = type === 'shipment'
  const subject = isShipment ? `Your order ${order.orderNumber} has shipped` : `Payment confirmed for order ${order.orderNumber}`
  const greeting = escapeHTML(order.shippingAddress?.fullName || 'there')
  const items = (order.items || []).map((item) => `${item.title}${item.variant ? ` — ${item.variant}` : ''} × ${item.quantity}`).join('\n')
  const trackingURL = /^https?:\/\//i.test(String(order.trackingUrl || '')) ? String(order.trackingUrl) : ''
  const tracking = `${order.trackingNumber ? `Tracking number: ${order.trackingNumber}` : ''}${trackingURL ? `${order.trackingNumber ? '\n' : ''}Track your shipment: ${trackingURL}` : ''}`
  const heading = isShipment ? 'Your order is on its way' : 'Thank you for your order'
  const total = formatMoney(order.total, order.currency)
  const statusText = isShipment
    ? `${heading}\n\n${tracking || 'Your order has been marked as shipped.'}`
    : `${heading}\n\nWe have received your payment for order ${order.orderNumber}. Total: ${total}.`
  const text = `Hi ${order.shippingAddress?.fullName || 'there'},\n\n${statusText}\n\nOrder ${order.orderNumber}\n${items}\n${isShipment ? '' : `Total: ${total}\n`}\nView your orders: ${siteURL.replace(/\/$/, '')}/account`
  const trackingHTML = order.trackingNumber || trackingURL
    ? `${order.trackingNumber ? `<p>Tracking number: <strong>${escapeHTML(order.trackingNumber)}</strong></p>` : ''}${trackingURL ? `<p><a href="${escapeHTML(trackingURL)}">Track your shipment</a></p>` : ''}`
    : ''
  const html = `<main style="font-family:Arial,sans-serif;line-height:1.6;color:#302522"><h1>${heading}</h1><p>Hi ${greeting},</p><p>${isShipment ? 'Your order has shipped.' : `We have received your payment for order <strong>${escapeHTML(order.orderNumber)}</strong>. Total: <strong>${escapeHTML(total)}</strong>.`}</p>${trackingHTML}<h2>Order ${escapeHTML(order.orderNumber)}</h2><ul>${(order.items || []).map((item) => `<li>${escapeHTML(item.title)}${item.variant ? ` — ${escapeHTML(item.variant)}` : ''} × ${escapeHTML(item.quantity)}</li>`).join('')}</ul><p><a href="${escapeHTML(`${siteURL.replace(/\/$/, '')}/account`)}">View your orders</a></p></main>`
  return { subject, text, html }
}

export function buildOwnerOrderEmail(order, siteURL = 'https://ginnynana.com') {
  const total = formatMoney(order.total, order.currency)
  const address = order.shippingAddress || {}
  const addressLines = [
    address.fullName,
    address.phone,
    address.address1,
    address.address2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
    address.country,
  ].filter(Boolean)
  const items = order.items || []
  const itemLines = items.map((item) => {
    const details = [item.variant, item.sku ? `SKU ${item.sku}` : ''].filter(Boolean).join(', ')
    return `- ${item.title}${details ? ` (${details})` : ''} × ${item.quantity}`
  })
  const adminURL = order.id
    ? `${siteURL.replace(/\/$/, '')}/admin/collections/orders/${encodeURIComponent(order.id)}`
    : `${siteURL.replace(/\/$/, '')}/admin/collections/orders`
  const subject = `New paid order ${order.orderNumber} — ${total}`
  const text = [
    'New paid order',
    '',
    `Order: ${order.orderNumber}`,
    `Total: ${total}`,
    `Customer: ${order.customerEmail || ''}`,
    `Payment: ${order.paymentProvider || 'PayPal'}`,
    '',
    'Ship to:',
    ...addressLines,
    '',
    'Items:',
    ...itemLines,
    ...(order.customerNote ? ['', 'Customer note:', order.customerNote] : []),
    '',
    `Admin: ${adminURL}`,
  ].join('\n')
  const html = `<main style="font-family:Arial,sans-serif;line-height:1.6;color:#302522"><h1>New paid order</h1><p><strong>${escapeHTML(order.orderNumber)}</strong> — ${escapeHTML(total)}</p><p>Customer: ${escapeHTML(order.customerEmail || '')}<br>Payment: ${escapeHTML(order.paymentProvider || 'PayPal')}</p><h2>Ship to</h2><p>${addressLines.map(escapeHTML).join('<br>')}</p><h2>Items</h2><ul>${items.map((item) => {
    const details = [item.variant, item.sku ? `SKU ${item.sku}` : ''].filter(Boolean).join(', ')
    return `<li>${escapeHTML(item.title)}${details ? ` (${escapeHTML(details)})` : ''} × ${escapeHTML(item.quantity)}</li>`
  }).join('')}</ul>${order.customerNote ? `<h2>Customer note</h2><p style="white-space:pre-wrap">${escapeHTML(order.customerNote)}</p>` : ''}<p><a href="${escapeHTML(adminURL)}">Open order in Admin</a></p></main>`
  return { subject, text, html }
}

export function buildContactNotificationEmail(message, siteURL = 'https://ginnynana.com') {
  const subjectLine = String(message.subject || '').replace(/[\r\n]+/g, ' ').trim() || 'No subject'
  const adminURL = message.id
    ? `${siteURL.replace(/\/$/, '')}/admin/collections/contact-messages/${encodeURIComponent(message.id)}`
    : `${siteURL.replace(/\/$/, '')}/admin/collections/contact-messages`
  const subject = `New contact message: ${subjectLine}`
  const text = [
    'New contact form message',
    '',
    `From: ${message.name || ''} <${message.email || ''}>`,
    `Subject: ${subjectLine}`,
    '',
    message.message || '',
    '',
    `Admin: ${adminURL}`,
  ].join('\n')
  const html = `<main style="font-family:Arial,sans-serif;line-height:1.6;color:#302522"><h1>New contact message</h1><p><strong>${escapeHTML(message.name)}</strong> &lt;${escapeHTML(message.email)}&gt;</p><p><strong>${escapeHTML(subjectLine)}</strong></p><p style="white-space:pre-wrap">${escapeHTML(message.message)}</p><p><a href="${escapeHTML(adminURL)}">Open in Admin</a></p></main>`
  return { subject, text, html }
}

export async function sendOrderEmail(order, type, { env = process.env, fetchImpl = fetch, retryDelayMs = 500, recipients = undefined } = {}) {
  const apiKey = getEnvironmentVariable('RESEND_API_KEY', env)
  const from = getEnvironmentVariable('ORDER_EMAIL_FROM', env)
  if (!apiKey || !from) return { sent: false, reason: 'not-configured' }

  const siteURL = getEnvironmentVariable('NEXT_PUBLIC_SITE_URL', env) || 'https://ginnynana.com'
  const email = buildOrderEmail(order, type, siteURL)
  const targets = Array.isArray(recipients) && recipients.length ? recipients : getOwnerNotificationRecipients(env)
  await postResendEmail({
    apiKey,
    from,
    to: [order.customerEmail],
    email,
    replyTo: targets[0],
    idempotencyKey: idempotencyKey('quickcart', `order-${order.orderNumber || order.id}`, type),
    fetchImpl,
    retryDelayMs,
  })
  return { sent: true }
}

export async function sendOwnerOrderNotification(order, { env = process.env, fetchImpl = fetch, retryDelayMs = 500, recipients = undefined } = {}) {
  const apiKey = getEnvironmentVariable('RESEND_API_KEY', env)
  const from = getEnvironmentVariable('ORDER_EMAIL_FROM', env)
  const targets = Array.isArray(recipients) && recipients.length ? recipients : getOwnerNotificationRecipients(env)
  if (!apiKey || !from || !targets.length) return { sent: false, reason: 'not-configured' }

  const siteURL = getEnvironmentVariable('NEXT_PUBLIC_SITE_URL', env) || 'https://ginnynana.com'
  const email = buildOwnerOrderEmail(order, siteURL)
  await postResendEmail({
    apiKey,
    from,
    to: targets,
    email,
    replyTo: order.customerEmail,
    idempotencyKey: idempotencyKey('quickcart', `order-${order.orderNumber || order.id}`, 'owner'),
    fetchImpl,
    retryDelayMs,
  })
  return { sent: true }
}

export async function sendContactNotification(message, { env = process.env, fetchImpl = fetch, retryDelayMs = 500, recipients = undefined } = {}) {
  const apiKey = getEnvironmentVariable('RESEND_API_KEY', env)
  const from = getEnvironmentVariable('ORDER_EMAIL_FROM', env)
  const targets = Array.isArray(recipients) && recipients.length ? recipients : getOwnerNotificationRecipients(env)
  if (!apiKey || !from || !targets.length) return { sent: false, reason: 'not-configured' }

  const siteURL = getEnvironmentVariable('NEXT_PUBLIC_SITE_URL', env) || 'https://ginnynana.com'
  const email = buildContactNotificationEmail(message, siteURL)
  await postResendEmail({
    apiKey,
    from,
    to: targets,
    email,
    replyTo: message.email,
    idempotencyKey: idempotencyKey('quickcart', `contact-${message.id || message.email}`, 'notification'),
    fetchImpl,
    retryDelayMs,
  })
  return { sent: true }
}
