import { toStorefrontSummary } from '@/lib/storefront-product'
import { getPublishedCatalog } from '@/lib/storefront-catalog'

export const dynamic = 'force-dynamic'

// Catalog payload is identical for every visitor; let the CDN serve repeat reads.
const PUBLIC_CACHE = 'public, max-age=60, s-maxage=900, stale-while-revalidate=86400'

export async function GET() {
  const docs = await getPublishedCatalog()
  return Response.json({ docs: docs.map(toStorefrontSummary) }, {
    headers: { 'Cache-Control': PUBLIC_CACHE },
  })
}
