import { readFileSync } from 'node:fs'
import { join } from 'node:path'

process.env.NODE_ENV = 'production'
process.env.QUICKCART_ENVIRONMENT ||= 'production'

const { getPayload } = await import('payload')
const { default: config } = await import('../payload.config')
const payload = await getPayload({ config })

const dataRoot = join(import.meta.dirname, '..', '..', 'auto-content-delivery', 'data', 'inventory-sync', 'staging')
const { plan } = JSON.parse(readFileSync(join(dataRoot, 'quickcart-media-alt-plan.json'), 'utf8'))

let ok = 0
const stale: any[] = []
for (const item of plan) {
  const media = await payload.findByID({ collection: 'media', id: item.mediaID, depth: 0, overrideAccess: true }).catch(() => null) as any
  if (!media) { stale.push({ mediaID: item.mediaID, reason: 'missing' }); continue }
  if (/\bsquare\b/i.test(String(media.altText || ''))) stale.push({ mediaID: item.mediaID, altText: media.altText })
  else if (String(media.altText || '') === item.newAlt) ok += 1
  else stale.push({ mediaID: item.mediaID, altText: media.altText, expected: item.newAlt })
}
console.log(JSON.stringify({ planned: plan.length, ok, stale: stale.length, staleSamples: stale.slice(0, 5) }, null, 2))
process.exit(0)
