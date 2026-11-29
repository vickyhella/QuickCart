import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { fetchPinterestBoards, getPinterestAccessToken } from '@/lib/pinterest-connection'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  try {
    const auth = await getPinterestAccessToken(payload)
    if (!auth) return NextResponse.json({ error: 'Connect Pinterest first.' }, { status: 400 })
    return NextResponse.json({ boards: await fetchPinterestBoards(auth.accessToken) })
  } catch (error) {
    console.error('Pinterest board list failed:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load Pinterest boards.' }, { status: 502 })
  }
}
