import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { syncNewsletterContact } from '@/lib/resend-contacts'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const page = Math.max(1, Math.floor(Number(body.page) || 1))
  const result = await payload.find({
    collection: 'newsletter-subscribers',
    limit: 5,
    page,
    sort: 'createdAt',
    depth: 0,
    overrideAccess: true,
  })

  let synced = 0
  let skipped = 0
  let failed = 0
  for (const subscriber of result.docs) {
    try {
      const sync = await syncNewsletterContact(subscriber.email, { status: subscriber.status })
      if (sync.synced) synced += 1
      else skipped += 1
    } catch (error) {
      failed += 1
      console.error('Newsletter contact sync failed:', error)
    }
  }

  return NextResponse.json({
    page,
    processed: result.docs.length,
    synced,
    skipped,
    failed,
    totalDocs: result.totalDocs,
    nextPage: result.hasNextPage ? page + 1 : null,
  })
}
