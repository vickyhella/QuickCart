import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { readPinterestConnection, savePinterestConnection } from '@/lib/pinterest-connection'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const boardId = String(body.boardId || '').trim()
  const boardName = String(body.boardName || '').trim()
  if (!boardId || boardId.length > 100 || boardName.length > 200) {
    return NextResponse.json({ error: 'Choose a valid Pinterest board.' }, { status: 400 })
  }

  const connection = await readPinterestConnection(payload)
  if (!connection) return NextResponse.json({ error: 'Connect Pinterest first.' }, { status: 400 })

  try {
    await savePinterestConnection(payload, { ...connection, boardId, boardName })
    return NextResponse.json({ ok: true, boardId, boardName })
  } catch (error) {
    console.error('Pinterest board selection failed:', error)
    return NextResponse.json({ error: 'Unable to save the Pinterest board.' }, { status: 500 })
  }
}
