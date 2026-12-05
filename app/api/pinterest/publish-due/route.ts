import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { publishDuePinterestPosts } from '@/lib/pinterest-publish'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  try {
    return NextResponse.json(await publishDuePinterestPosts(payload))
  } catch (error) {
    console.error('Admin Pinterest publishing failed:', error)
    const message = error instanceof Error ? error.message : 'Pinterest publishing failed.'
    return NextResponse.json({ error: message }, { status: message.includes('Connect Pinterest') ? 400 : 502 })
  }
}
