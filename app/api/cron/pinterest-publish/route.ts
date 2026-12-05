import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { getEnvironmentVariable } from '@/lib/environment-config'
import { publishDuePinterestPosts } from '@/lib/pinterest-publish'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request) {
  const secret = getEnvironmentVariable('CRON_SECRET')
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
  }

  const payload = await getPayload({ config })
  try {
    return NextResponse.json(await publishDuePinterestPosts(payload))
  } catch (error) {
    console.error('Pinterest publishing failed:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Pinterest publishing failed.' }, { status: 503 })
  }
}
