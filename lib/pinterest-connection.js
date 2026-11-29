import { getEnvironmentVariable } from './environment-config'
import { decryptPinterestSecret, encryptPinterestSecret } from './pinterest-token-crypto'

const SETTINGS_SLUG = 'marketing-settings'
const TOKEN_URL = 'https://api.pinterest.com/v5/oauth/token'
const API_URL = 'https://api.pinterest.com/v5'
const REFRESH_WINDOW_MS = 5 * 60 * 1000

function basicAuth(appId, appSecret) {
  return `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`
}

async function readJson(response) {
  const text = await response.text()
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    return {}
  }
}

function tokenError(action, response, data) {
  return new Error(`Pinterest ${action} failed (${response.status}): ${data?.message || data?.error_description || data?.error || 'Unknown error'}`)
}

function toTokenRecord(data, now = Date.now()) {
  return {
    accessToken: String(data.access_token || ''),
    refreshToken: String(data.refresh_token || ''),
    expiresAt: data.expires_in ? new Date(now + Number(data.expires_in) * 1000).toISOString() : '',
    refreshExpiresAt: data.refresh_token_expires_in ? new Date(now + Number(data.refresh_token_expires_in) * 1000).toISOString() : '',
    scope: String(data.scope || ''),
  }
}

export function pinterestRedirectUri(requestUrl, env = process.env) {
  const configured = getEnvironmentVariable('PINTEREST_REDIRECT_URI', env)
  if (configured) return configured
  const site = getEnvironmentVariable('NEXT_PUBLIC_SITE_URL', env) || new URL(requestUrl).origin
  return `${site.replace(/\/$/, '')}/auth/pinterest/callback`
}

export function buildPinterestAuthorizationUrl({ appId, redirectUri, state }) {
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'boards:read,boards:write,pins:read,pins:write',
    state,
  })
  return `https://www.pinterest.com/oauth/?${params.toString()}`
}

export async function exchangePinterestCode(code, redirectUri, { env = process.env, fetchImpl = fetch } = {}) {
  const appId = getEnvironmentVariable('PINTEREST_APP_ID', env)
  const appSecret = getEnvironmentVariable('PINTEREST_APP_SECRET', env)
  if (!appId || !appSecret) throw new Error('PINTEREST_APP_ID and PINTEREST_APP_SECRET are not configured.')
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: basicAuth(appId, appSecret),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      continuous_refresh: 'true',
    }),
    signal: AbortSignal.timeout(15000),
  })
  const data = await readJson(response)
  if (!response.ok || !data.access_token) throw tokenError('token exchange', response, data)
  return toTokenRecord(data)
}

export async function refreshPinterestToken(refreshToken, { env = process.env, fetchImpl = fetch } = {}) {
  const appId = getEnvironmentVariable('PINTEREST_APP_ID', env)
  const appSecret = getEnvironmentVariable('PINTEREST_APP_SECRET', env)
  if (!appId || !appSecret) throw new Error('PINTEREST_APP_ID and PINTEREST_APP_SECRET are not configured.')
  if (!refreshToken) throw new Error('Pinterest refresh token is missing.')
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: basicAuth(appId, appSecret),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    signal: AbortSignal.timeout(15000),
  })
  const data = await readJson(response)
  if (!response.ok || !data.access_token) throw tokenError('token refresh', response, data)
  return toTokenRecord(data)
}

export async function readPinterestConnection(payload, secret = getEnvironmentVariable('PAYLOAD_SECRET')) {
  const settings = await payload.findGlobal({ slug: SETTINGS_SLUG, depth: 0, overrideAccess: true })
  let raw = settings?.pinterestConnection
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!raw || typeof raw !== 'object') return null
  const accessToken = decryptPinterestSecret(raw.accessToken, secret)
  if (!accessToken) return null
  return {
    accessToken,
    refreshToken: decryptPinterestSecret(raw.refreshToken, secret) || '',
    expiresAt: raw.expiresAt || '',
    refreshExpiresAt: raw.refreshExpiresAt || '',
    boardId: String(raw.boardId || ''),
    boardName: String(raw.boardName || ''),
    connectedAt: raw.connectedAt || '',
    scope: String(raw.scope || ''),
  }
}

export async function savePinterestConnection(payload, connection, secret = getEnvironmentVariable('PAYLOAD_SECRET')) {
  if (!secret) throw new Error('PAYLOAD_SECRET is required to save Pinterest credentials.')
  const data = {
    accessToken: encryptPinterestSecret(connection.accessToken, secret),
    refreshToken: encryptPinterestSecret(connection.refreshToken, secret),
    expiresAt: connection.expiresAt || '',
    refreshExpiresAt: connection.refreshExpiresAt || '',
    boardId: connection.boardId ? String(connection.boardId) : '',
    boardName: connection.boardName ? String(connection.boardName) : '',
    connectedAt: connection.connectedAt || new Date().toISOString(),
    scope: connection.scope || '',
  }
  await payload.updateGlobal({
    slug: SETTINGS_SLUG,
    data: { pinterestConnection: data },
    overrideAccess: true,
  })
}

export async function clearPinterestConnection(payload) {
  await payload.updateGlobal({
    slug: SETTINGS_SLUG,
    data: { pinterestConnection: null },
    overrideAccess: true,
  })
}

export function pinterestConnectionStatus(connection) {
  if (!connection) return { connected: false, boardId: '', boardName: '', expiresAt: '', needsRefresh: false }
  const expiresAt = connection.expiresAt ? new Date(connection.expiresAt).getTime() : 0
  return {
    connected: true,
    boardId: connection.boardId,
    boardName: connection.boardName,
    expiresAt: connection.expiresAt,
    needsRefresh: Boolean(expiresAt && expiresAt <= Date.now() + REFRESH_WINDOW_MS),
  }
}

export async function getPinterestAccessToken(payload, { env = process.env, fetchImpl = fetch } = {}) {
  const connection = await readPinterestConnection(payload, getEnvironmentVariable('PAYLOAD_SECRET', env))
  if (connection) {
    const expiresAt = connection.expiresAt ? new Date(connection.expiresAt).getTime() : 0
    if (connection.accessToken && (!expiresAt || expiresAt > Date.now() + REFRESH_WINDOW_MS)) {
      return {
        accessToken: connection.accessToken,
        boardId: connection.boardId || getEnvironmentVariable('PINTEREST_BOARD_ID', env) || '',
        source: 'connection',
      }
    }
    const refreshExpiresAt = connection.refreshExpiresAt ? new Date(connection.refreshExpiresAt).getTime() : 0
    if (connection.refreshToken && (!refreshExpiresAt || refreshExpiresAt > Date.now())) {
      const refreshed = await refreshPinterestToken(connection.refreshToken, { env, fetchImpl })
      const next = {
        ...connection,
        ...refreshed,
        refreshToken: refreshed.refreshToken || connection.refreshToken,
        refreshExpiresAt: refreshed.refreshExpiresAt || connection.refreshExpiresAt,
      }
      await savePinterestConnection(payload, next, getEnvironmentVariable('PAYLOAD_SECRET', env))
      return {
        accessToken: next.accessToken,
        boardId: next.boardId || getEnvironmentVariable('PINTEREST_BOARD_ID', env) || '',
        source: 'connection',
      }
    }
    throw new Error('Pinterest authorization expired. Reconnect Pinterest in Marketing Studio.')
  }

  const accessToken = getEnvironmentVariable('PINTEREST_ACCESS_TOKEN', env)
  if (!accessToken) return null
  return {
    accessToken,
    boardId: getEnvironmentVariable('PINTEREST_BOARD_ID', env) || '',
    source: 'environment',
  }
}

export async function fetchPinterestBoards(accessToken, fetchImpl = fetch) {
  const boards = []
  let bookmark = ''
  for (let page = 0; page < 10; page += 1) {
    const url = new URL(`${API_URL}/boards`)
    url.searchParams.set('page_size', '100')
    if (bookmark) url.searchParams.set('bookmark', bookmark)
    const response = await fetchImpl(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    })
    const data = await readJson(response)
    if (!response.ok) throw tokenError('board list', response, data)
    boards.push(...(Array.isArray(data.items) ? data.items : []).map((board) => ({
      id: String(board.id),
      name: String(board.name || 'Untitled board'),
      privacy: String(board.privacy || ''),
    })))
    bookmark = String(data.bookmark || '')
    if (!bookmark) break
  }
  return boards
}
