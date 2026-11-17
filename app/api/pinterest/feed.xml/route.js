import { getPublishedCatalog } from '@/lib/storefront-catalog'
import { getEnvironmentVariable } from '@/lib/environment-config'
import { getPriceDetails } from '@/lib/product-pricing'
import { storefrontOrigin } from '@/lib/storefront-seo'
import { textResponse } from '@/lib/compressed-response'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const xml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;')

const plainText = (value = '') => String(value)
  .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/[`*_>#~]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const urlFor = (value, base) => {
  if (!value) return ''
  try { return new URL(value, base).toString() } catch { return '' }
}

const mediaDoc = (value) => value && typeof value === 'object' ? value : null

// Pinterest requires ISO-4217 codes ('1.00 USD'); display symbols such as '$' are rejected as price formatting errors.
const CURRENCY_SYMBOL_CODES = {
  $: 'USD', 'US$': 'USD', '€': 'EUR', '£': 'GBP', 'CA$': 'CAD', 'A$': 'AUD', 'NZ$': 'NZD',
  'HK$': 'HKD', 'S$': 'SGD', '¥': 'CNY', '￥': 'CNY', '₹': 'INR', '₩': 'KRW', 'R$': 'BRL', '₽': 'RUB',
}

const currencyCode = (value) => {
  const raw = String(value || '').trim()
  if (/^[A-Za-z]{3}$/.test(raw)) return raw.toUpperCase()
  return CURRENCY_SYMBOL_CODES[raw] || CURRENCY_SYMBOL_CODES[raw.toUpperCase()] || 'USD'
}

export async function GET(request) {
  const productsWithMedia = await getPublishedCatalog()

  // Item links must sit on the verified storefront domain, never on a deploy preview host.
  const siteURL = storefrontOrigin
  const currency = currencyCode(getEnvironmentVariable('NEXT_PUBLIC_CURRENCY'))
  const entries = productsWithMedia.flatMap((product) => {
    const shippingWeight = Number(product.shippingWeight) > 0 ? Number(product.shippingWeight) : 0.2
    const featured = mediaDoc(product.featuredImage)
    const gallery = (product.gallery || []).map(mediaDoc).filter(Boolean)
    const configuredVariants = product.variants || []
    const variants = configuredVariants.filter((variant) => variant.enabled !== false)
    const rows = configuredVariants.length ? variants : [null]
    const groupId = product.sku || product.id

    return rows.map((variant) => {
      const variantImage = mediaDoc(variant?.image)
      const mainImage = variantImage || featured || gallery[0]
      const imageURL = urlFor(mainImage?.url, siteURL)
      const { price, salePrice, onSale } = getPriceDetails(product, variant)
      if (!imageURL || !Number.isFinite(price) || price <= 0) return null
      const additionalImages = [...new Set([featured, ...gallery].map((image) => urlFor(image?.url, siteURL)).filter((url) => url && url !== imageURL))].slice(0, 10)
      const nameParts = [variant?.length, variant?.shape, variant?.size?.toUpperCase()].filter(Boolean)
      const title = `${product.title}${nameParts.length ? ` - ${nameParts.join(' ')}` : ''}`
      const link = new URL(`/product/${encodeURIComponent(product.slug || product.id)}/`, siteURL)
      if (variant?.id) link.searchParams.set('variant', String(variant.id))
      const available = !variant?.trackStock || Number(variant.stock ?? 0) > 0
      const altTexts = [mainImage?.altText || `${product.title}${nameParts.length ? ` ${nameParts.join(' ')}` : ''}`, ...additionalImages.map((_, index) => [featured, ...gallery].filter(Boolean)[index]?.altText || `${product.title} product view ${index + 2}`)]
      const size = variant?.size ? `<g:size>${xml(variant.size.toUpperCase())}</g:size>` : ''
      const variantNames = variant ? '<g:variant_names>Length,Shape,Size</g:variant_names>' : ''
      const variantValues = variant ? `<g:variant_values>${xml([variant.length, variant.shape, variant.size?.toUpperCase()].filter(Boolean).join(','))}</g:variant_values>` : ''
      const moreImages = additionalImages.map((url) => `<g:additional_image_link>${xml(url)}</g:additional_image_link>`).join('')
      return `<item>
        <g:id>${xml(variant?.sku || (variant ? `${groupId}-${variant.id}` : groupId))}</g:id>
        ${variants.length ? `<g:item_group_id>${xml(groupId)}</g:item_group_id>` : ''}
        <g:title>${xml(title)}</g:title>
        <g:description>${xml(plainText(product.description || product.title))}</g:description>
        <g:link>${xml(link.toString())}</g:link>
        <g:image_link>${xml(imageURL)}</g:image_link>
        ${moreImages}
        <g:alt_text>${xml(altTexts.join(', '))}</g:alt_text>
        <g:price>${price.toFixed(2)} ${xml(currency)}</g:price>
        ${onSale ? `<g:sale_price>${salePrice.toFixed(2)} ${xml(currency)}</g:sale_price>` : ''}
        <g:availability>${available ? 'in stock' : 'out of stock'}</g:availability>
        <g:condition>${xml(product.condition || 'new')}</g:condition>
        <g:shipping_weight>${shippingWeight} kg</g:shipping_weight>
        <g:brand>${xml(product.brand || 'Ginny Nana')}</g:brand>
        <g:product_type>${xml(product.category === 'press-on-nails' ? 'Beauty & Personal Care > Nails > Press-on Nails' : product.category || 'Press-on Nails')}</g:product_type>
        <g:google_product_category>${xml(product.googleProductCategory || 'Health & Beauty > Personal Care > Cosmetics > Nail Care > False Nails')}</g:google_product_category>
        ${product.color ? `<g:color>${xml(product.color)}</g:color>` : ''}
        ${size}
        ${product.material ? `<g:material>${xml(product.material)}</g:material>` : ''}
        ${product.gender ? `<g:gender>${xml(product.gender)}</g:gender>` : ''}
        ${product.ageGroup ? `<g:age_group>${xml(product.ageGroup)}</g:age_group>` : ''}
        <g:adult>${product.adult === true ? 'true' : 'false'}</g:adult>
        ${product.gtin ? `<g:gtin>${xml(product.gtin)}</g:gtin>` : ''}
        ${product.mpn ? `<g:mpn>${xml(product.mpn)}</g:mpn>` : ''}
        ${variantNames}
        ${variantValues}
        ${Number(product.multipack || 0) > 1 ? `<g:multipack>${Math.floor(Number(product.multipack))}</g:multipack>` : ''}
      </item>`
    }).filter(Boolean)
  })

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel><title>Ginny Nana Products</title><link>${xml(siteURL)}</link><description>Published product catalog</description>
    ${entries.join('\n')}
  </channel>
</rss>`

  return textResponse(request, feed, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400' })
}
