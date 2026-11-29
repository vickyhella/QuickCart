import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { pinterestConnectionStatus, readPinterestConnection } from '@/lib/pinterest-connection'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const connection = await readPinterestConnection(payload)
  return NextResponse.json(pinterestConnectionStatus(connection))
}
