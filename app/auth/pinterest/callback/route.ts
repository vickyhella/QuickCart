import { NextResponse, type NextRequest } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { exchangePinterestCode, pinterestRedirectUri, readPinterestConnection, savePinterestConnection } from '@/lib/pinterest-connection'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.redirect(new URL('/admin/login', request.url))

  const url = new URL(request.url)
  const state = url.searchParams.get('state') || ''
  const code = url.searchParams.get('code') || ''
  const cookieState = request.cookies.get('pinterest_oauth_state')?.value || ''
  const errorRedirect = (reason: string) => {
    const response = NextResponse.redirect(new URL(`/admin/collections/pinterest-posts?pinterest=${reason}`, request.url))
    response.cookies.set('pinterest_oauth_state', '', { maxAge: 0, path: '/auth/pinterest' })
    return response
  }

  if (url.searchParams.get('error') || !code || !state || state !== cookieState) return errorRedirect('error')

  try {
    const tokens = await exchangePinterestCode(code, pinterestRedirectUri(request.url))
    const existing = await readPinterestConnection(payload)
    await savePinterestConnection(payload, {
      ...tokens,
      boardId: existing?.boardId || '',
      boardName: existing?.boardName || '',
      connectedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Pinterest OAuth callback failed:', error)
    return errorRedirect('error')
  }

  return errorRedirect('connected')
}
