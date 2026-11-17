import { getPublishedCatalog } from '@/lib/storefront-catalog'
import { textResponse } from '@/lib/compressed-response'

export const dynamic = 'force-dynamic'

// Catalog payload is identical for every visitor; let the CDN serve repeat reads.
const PUBLIC_CACHE = 'public, max-age=60, s-maxage=900, stale-while-revalidate=86400'

// Storefront client only reads these fields (cart totals, nav fallback, dimension filters).
// Keep the payload small: the full summary is ~5x larger and is never used in the browser.
function toClientProduct(product: Record<string, any>) {
  const image = product.featuredImage && typeof product.featuredImage === 'object' ? product.featuredImage : null
  return {
    id: product.id,
    title: product.title,
    slug: product.slug,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    createdAt: product.createdAt,
    isNew: product.isNew,
    isBestSeller: product.isBestSeller,
    length: product.length,
    shape: product.shape,
    featuredImage: image ? {
      url: image.url,
      altText: image.altText,
      width: image.width,
      height: image.height,
    } : null,
    // Compact tuples: [id, price, compareAtPrice, length, shape]. Decoded by toStorefrontProduct.
    variants: (product.variants || [])
      .filter((variant: Record<string, any>) => variant.enabled !== false)
      .map((variant: Record<string, any>) => [variant.id, variant.price, variant.compareAtPrice, variant.length, variant.shape]),
  }
}

export async function GET(request: Request) {
  const docs = await getPublishedCatalog()
  return textResponse(request, JSON.stringify({ docs: docs.map(toClientProduct) }), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': PUBLIC_CACHE,
  })
}
