import assert from 'node:assert/strict'
import test from 'node:test'
import { publishDuePinterestPosts } from '../lib/pinterest-publish.js'
import { encryptPinterestSecret } from '../lib/pinterest-token-crypto.js'

const secret = 'test-pinterest-secret'
const env = {
  NODE_ENV: 'production',
  QUICKCART_ENVIRONMENT: 'production',
  PAYLOAD_SECRET: secret,
  NEXT_PUBLIC_SITE_URL: 'https://ginnynana.com',
} as const

test('publishes a due Pinterest post with the connected account', async () => {
  const updates: any[] = []
  const requests: any[] = []
  const payload: any = {
    findGlobal: async () => ({
      pinterestConnection: {
        accessToken: encryptPinterestSecret('pina_token', secret),
        refreshToken: encryptPinterestSecret('pinr_refresh', secret),
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        boardId: 'board-1',
        boardName: 'Ginny Nana',
        connectedAt: new Date().toISOString(),
        scope: 'pins:write',
      },
    }),
    find: async () => ({
      totalDocs: 1,
      docs: [{
        id: 7,
        title: 'Nails',
        description: 'Description',
        link: 'https://ginnynana.com/product/nails/',
        imageURL: 'https://ginnynana.com/image.webp',
        product: { id: 'product-1', slug: 'nails' },
        variantId: '',
      }],
    }),
    update: async ({ data }) => { updates.push(data) },
  }

  const result = await publishDuePinterestPosts(payload, {
    env,
    now: Date.now(),
    fetchImpl: async (url, options) => {
      requests.push({ url, options })
      return new Response(JSON.stringify({ id: 'pin-1' }), { status: 200 })
    },
  })

  assert.deepEqual(result, { processed: 1, remaining: 0, results: [{ id: 7, status: 'published' }] })
  assert.equal(requests[0].url, 'https://api.pinterest.com/v5/pins')
  assert.equal(JSON.parse(requests[0].options.body).board_id, 'board-1')
  assert.deepEqual(updates[0], { status: 'published', pinId: 'pin-1', publishedAt: updates[0].publishedAt, lastError: null })
})
