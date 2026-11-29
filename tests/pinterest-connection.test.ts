import assert from 'node:assert/strict'
import test from 'node:test'
import { decryptPinterestSecret, encryptPinterestSecret } from '../lib/pinterest-token-crypto.js'
import {
  buildPinterestAuthorizationUrl,
  exchangePinterestCode,
  fetchPinterestBoards,
  getPinterestAccessToken,
  pinterestRedirectUri,
} from '../lib/pinterest-connection.js'

const env = {
  NODE_ENV: 'production',
  QUICKCART_ENVIRONMENT: 'production',
  PINTEREST_APP_ID: 'app-id',
  PINTEREST_APP_SECRET: 'app-secret',
  PAYLOAD_SECRET: 'test-payload-secret',
  NEXT_PUBLIC_SITE_URL: 'https://ginnynana.com',
} as const

test('builds the Pinterest OAuth URL and redirect URI', () => {
  const url = new URL(buildPinterestAuthorizationUrl({ appId: 'app-id', redirectUri: 'https://ginnynana.com/auth/pinterest/callback', state: 'state-1' }))
  assert.equal(url.origin + url.pathname, 'https://www.pinterest.com/oauth/')
  assert.equal(url.searchParams.get('client_id'), 'app-id')
  assert.equal(url.searchParams.get('state'), 'state-1')
  assert.match(url.searchParams.get('scope') || '', /pins:write/)
  assert.equal(pinterestRedirectUri('http://localhost:3000/auth/pinterest/start', env), 'https://ginnynana.com/auth/pinterest/callback')
})

test('exchanges an authorization code and reads boards', async () => {
  const requests: any[] = []
  const fetchImpl = async (url, options) => {
    requests.push({ url, options })
    if (url === 'https://api.pinterest.com/v5/oauth/token') {
      return new Response(JSON.stringify({ access_token: 'pina_token', refresh_token: 'pinr_refresh', expires_in: 2592000, refresh_token_expires_in: 5184000, scope: 'boards:read pins:write' }), { status: 200 })
    }
    return new Response(JSON.stringify({ items: [{ id: '123', name: 'Ginny Nana', privacy: 'PUBLIC' }], bookmark: null }), { status: 200 })
  }

  const tokens = await exchangePinterestCode('code-1', 'https://ginnynana.com/auth/pinterest/callback', { env, fetchImpl })
  assert.equal(tokens.accessToken, 'pina_token')
  assert.equal(tokens.refreshToken, 'pinr_refresh')
  assert.equal(requests[0].options.headers.Authorization, `Basic ${Buffer.from('app-id:app-secret').toString('base64')}`)
  assert.match(String(requests[0].options.body), /grant_type=authorization_code/)

  const boards = await fetchPinterestBoards(tokens.accessToken, fetchImpl)
  assert.deepEqual(boards, [{ id: '123', name: 'Ginny Nana', privacy: 'PUBLIC' }])
})

test('refreshes an expired stored access token and saves the replacement', async () => {
  const secret = env.PAYLOAD_SECRET
  const updates: any[] = []
  const payload: any = {
    findGlobal: async () => ({
      pinterestConnection: {
        accessToken: encryptPinterestSecret('pina_old', secret),
        refreshToken: encryptPinterestSecret('pinr_refresh', secret),
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        boardId: '123',
        boardName: 'Ginny Nana',
        connectedAt: new Date().toISOString(),
        scope: 'boards:read',
      },
    }),
    updateGlobal: async ({ data }) => { updates.push(data) },
  }
  const fetchImpl = async () => new Response(JSON.stringify({ access_token: 'pina_new', refresh_token: 'pinr_new', expires_in: 2592000, refresh_token_expires_in: 5184000, scope: 'boards:read' }), { status: 200 })

  const auth = await getPinterestAccessToken(payload, { env, fetchImpl })
  assert.equal(auth.accessToken, 'pina_new')
  assert.equal(auth.boardId, '123')
  assert.equal(updates.length, 1)
  assert.equal(decryptPinterestSecret(updates[0].pinterestConnection.accessToken, secret), 'pina_new')
  assert.equal(decryptPinterestSecret(updates[0].pinterestConnection.refreshToken, secret), 'pinr_new')
})
