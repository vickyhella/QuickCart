import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { getEnvironmentVariable } from '@/lib/environment-config'
import { getNewsletterStatusUpdate, verifyResendWebhook } from '@/lib/resend-webhook'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  const secret = getEnvironmentVariable('RESEND_WEBHOOK_SECRET')
  if (!secret) return NextResponse.json({ error: 'Webhook not configured.' }, { status: 503 })

  const rawBody = await request.text()
  if (!verifyResendWebhook({ payload: rawBody, headers: request.headers, secret })) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 })
  }

  let event
  try {
    event = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 })
  }

  const update = getNewsletterStatusUpdate(event)
  if (!update) return NextResponse.json({ received: true })

  try {
    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'newsletter-subscribers',
      where: { email: { equals: update.email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const subscriber = result.docs[0]
    if (subscriber && subscriber.status !== update.status) {
      await payload.update({
        collection: 'newsletter-subscribers',
        id: subscriber.id,
        data: { status: update.status },
        overrideAccess: true,
      })
    }
  } catch (error) {
    console.error('Resend webhook newsletter sync failed:', error)
    return NextResponse.json({ error: 'Unable to process webhook.' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}
