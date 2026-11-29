import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { isAdminUser } from '@/lib/admin-access'
import { getEnvironmentVariable } from '@/lib/environment-config'
import { buildPinterestAuthorizationUrl, pinterestRedirectUri } from '@/lib/pinterest-connection'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return NextResponse.redirect(new URL('/admin/login', request.url))

  const appId = getEnvironmentVariable('PINTEREST_APP_ID')
  if (!appId) {
    return NextResponse.redirect(new URL('/admin/collections/pinterest-posts?pinterest=missing-config', request.url))
  }

  const state = randomBytes(24).toString('hex')
  const redirectUri = pinterestRedirectUri(request.url)
  const response = NextResponse.redirect(buildPinterestAuthorizationUrl({ appId, redirectUri, state }))
  response.cookies.set('pinterest_oauth_state', state, {
    httpOnly: true,
    secure: new URL(request.url).protocol === 'https:',
    sameSite: 'lax',
    path: '/auth/pinterest',
    maxAge: 600,
  })
  return response
}
