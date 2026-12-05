import { pinterestProductLink } from './pinterest-product-link'
import { getPinterestAccessToken } from './pinterest-connection'

const BATCH_LIMIT = 5
const BATCH_BUDGET_MS = 20_000
const PIN_TIMEOUT_MS = 5_000
const SAVE_RESERVE_MS = 3_000

/**
 * Publish scheduled Pins that are due. Shared by the authenticated cron route
 * and the Admin "Publish due now" action.
 */
export async function publishDuePinterestPosts(payload, { fetchImpl = fetch, now = Date.now(), env = process.env } = {}) {
  const auth = await getPinterestAccessToken(payload, { env, fetchImpl })
  if (!auth?.boardId) throw new Error('Connect Pinterest and choose a board in Marketing Studio.')

  const deadline = performance.now() + BATCH_BUDGET_MS
  const due = await payload.find({
    collection: 'pinterest-posts',
    where: { and: [{ status: { equals: 'scheduled' } }, { scheduledAt: { less_than_equal: new Date(now).toISOString() } }] },
    limit: BATCH_LIMIT,
    sort: ['scheduledAt', 'id'],
    depth: 1,
    overrideAccess: true,
  })
  const results = []

  for (const post of due.docs) {
    if (deadline - performance.now() < PIN_TIMEOUT_MS + SAVE_RESERVE_MS) break
    try {
      const imageMedia = post.imageMedia && typeof post.imageMedia === 'object' ? post.imageMedia : null
      const imageURL = String(imageMedia?.url || post.imageURL || '')
      if (!imageURL.startsWith('https://')) throw new Error('The Pin image must use a public HTTPS URL.')
      const pinterestResponse = await fetchImpl('https://api.pinterest.com/v5/pins', {
        method: 'POST',
        signal: AbortSignal.timeout(PIN_TIMEOUT_MS),
        headers: { Authorization: `Bearer ${auth.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          board_id: auth.boardId,
          title: String(post.title).slice(0, 100),
          description: String(post.description || '').slice(0, 500),
          link: pinterestProductLink(typeof post.product === 'object' ? post.product : { id: post.product }, post.variantId, post.link),
          media_source: { source_type: 'image_url', url: imageURL, is_standard: true },
        }),
      })
      const result = await pinterestResponse.json().catch(() => ({}))
      if (!pinterestResponse.ok) throw new Error(result.message || `Pinterest API returned HTTP ${pinterestResponse.status}.`)
      if (typeof result.id !== 'string' || !result.id) throw new Error('Pinterest did not return a Pin ID. Check Pinterest before retrying.')
      await payload.update({ collection: 'pinterest-posts', id: post.id, data: { status: 'published', pinId: result.id, publishedAt: new Date().toISOString(), lastError: null }, overrideAccess: true })
      results.push({ id: post.id, status: 'published' })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pinterest publishing failed.'
      await payload.update({ collection: 'pinterest-posts', id: post.id, data: { status: 'failed', lastError: message }, overrideAccess: true })
      results.push({ id: post.id, status: 'failed', error: message })
    }
  }

  const total = Number(due.totalDocs || due.docs.length)
  return { processed: results.length, remaining: Math.max(0, total - results.length), results }
}
