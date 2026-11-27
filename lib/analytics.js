import { getPriceDetails } from '@/lib/product-pricing'

const DEFAULT_CURRENCY = 'USD'
const MAX_PENDING_EVENTS = 50

let analyticsReady = false
let pendingEvents = []

function normalizeCurrency(value) {
  const currency = String(value || '').trim().toUpperCase()
  return /^[A-Z]{3}$/.test(currency) ? currency : DEFAULT_CURRENCY
}

function pushEvent(name, params) {
  if (typeof window === 'undefined') return
  if (analyticsReady && typeof window.gtag === 'function') {
    window.gtag('event', name, params)
    return
  }
  if (pendingEvents.length < MAX_PENDING_EVENTS) pendingEvents.push([name, params])
}

// gtag.js processes the inline config after hydration; events fired before that
// are queued here and flushed once the Google Analytics component is ready.
export function markAnalyticsReady() {
  if (analyticsReady || typeof window === 'undefined') return
  analyticsReady = true
  if (typeof window.gtag !== 'function') {
    pendingEvents = []
    return
  }
  for (const [name, params] of pendingEvents) window.gtag('event', name, params)
  pendingEvents = []
}

export function toAnalyticsItem(product, variant, quantity = 1) {
  if (!product) return null
  const price = getPriceDetails(product, variant).currentPrice
  const variantLabel = [variant?.length, variant?.shape, String(variant?.size || '').toUpperCase()].filter(Boolean).join(' / ')
  return {
    item_id: String(variant?.sku || (variant?.id ? `${product._id || product.id}-${variant.id}` : product.sku || product._id || product.id || '')),
    item_name: String(product.name || product.title || 'Product'),
    ...(product.brand ? { item_brand: String(product.brand) } : {}),
    ...(product.category ? { item_category: String(product.category) } : {}),
    ...(variantLabel ? { item_variant: variantLabel } : {}),
    price: Number(price) || 0,
    quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
  }
}

export function trackViewItem(product, variant, currency) {
  const item = toAnalyticsItem(product, variant)
  if (!item) return
  pushEvent('view_item', {
    currency: normalizeCurrency(currency),
    value: item.price * item.quantity,
    items: [item],
  })
}

export function trackAddToCart(product, variant, currency, quantity = 1) {
  const item = toAnalyticsItem(product, variant, quantity)
  if (!item) return
  pushEvent('add_to_cart', {
    currency: normalizeCurrency(currency),
    value: item.price * item.quantity,
    items: [item],
  })
}

export function trackBeginCheckout(items, currency, coupon) {
  const analyticsItems = (items || []).filter(Boolean)
  if (!analyticsItems.length) return
  pushEvent('begin_checkout', {
    currency: normalizeCurrency(currency),
    value: analyticsItems.reduce((total, item) => total + item.price * item.quantity, 0),
    ...(coupon ? { coupon: String(coupon) } : {}),
    items: analyticsItems,
  })
}

export function trackPurchase({ orderNumber, currency, total, items, shipping, tax, coupon }) {
  if (!orderNumber) return
  pushEvent('purchase', {
    transaction_id: String(orderNumber),
    affiliation: 'Ginny Nana',
    currency: normalizeCurrency(currency),
    value: Number(total) || 0,
    ...(Number(shipping) ? { shipping: Number(shipping) } : {}),
    ...(Number(tax) ? { tax: Number(tax) } : {}),
    ...(coupon ? { coupon: String(coupon) } : {}),
    items: Array.isArray(items) ? items : [],
  })
}
