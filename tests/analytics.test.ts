import assert from 'node:assert/strict'
import test from 'node:test'
import {
  markAnalyticsReady,
  toAnalyticsItem,
  trackAddToCart,
  trackBeginCheckout,
  trackPurchase,
  trackViewItem,
} from '../lib/analytics.js'

const events: any[][] = []
;(globalThis as any).window = { gtag: (...args: any[]) => events.push(args) }
markAnalyticsReady()

const product = {
  _id: 'prod-1',
  name: 'Nails',
  brand: 'Ginny Nana',
  category: 'press-on-nails',
  price: 20,
}
const variant = { id: 'var-1', sku: 'SKU-1', length: 'short', shape: 'oval', size: 's' }

test('maps storefront products and variants to GA4 items', () => {
  assert.deepEqual(toAnalyticsItem(product, variant, 2), {
    item_id: 'SKU-1',
    item_name: 'Nails',
    item_brand: 'Ginny Nana',
    item_category: 'press-on-nails',
    item_variant: 'short / oval / S',
    price: 20,
    quantity: 2,
  })
  assert.equal(toAnalyticsItem(product, { id: 'var-2' }).item_id, 'prod-1-var-2')
})

test('view_item and add_to_cart normalize currency and value', () => {
  events.length = 0
  trackViewItem(product, variant, '$')
  assert.deepEqual(events[0], ['event', 'view_item', {
    currency: 'USD',
    value: 20,
    items: [{ item_id: 'SKU-1', item_name: 'Nails', item_brand: 'Ginny Nana', item_category: 'press-on-nails', item_variant: 'short / oval / S', price: 20, quantity: 1 }],
  }])

  trackAddToCart(product, variant, 'usd', 2)
  assert.equal(events[1][2].currency, 'USD')
  assert.equal(events[1][2].value, 40)
  assert.equal(events[1][2].items[0].quantity, 2)
})

test('begin_checkout sums item values and keeps the coupon', () => {
  events.length = 0
  const first = toAnalyticsItem(product, variant, 2)
  const second = toAnalyticsItem({ ...product, _id: 'prod-2', name: 'Second', price: 15 }, null, 1)
  trackBeginCheckout([first, second], 'USD', 'SAVE10')
  assert.equal(events[0][1], 'begin_checkout')
  assert.equal(events[0][2].value, 55)
  assert.equal(events[0][2].coupon, 'SAVE10')
  assert.equal(events[0][2].items.length, 2)
})

test('purchase keeps transaction, shipping, tax and coupon parameters', () => {
  events.length = 0
  trackPurchase({
    orderNumber: 'GN-ABC123',
    currency: 'USD',
    total: 42.5,
    shipping: 5,
    tax: 2,
    coupon: 'SAVE10',
    items: [{ item_id: 'SKU-1', item_name: 'Nails', price: 20, quantity: 2 }],
  })
  assert.deepEqual(events[0], ['event', 'purchase', {
    transaction_id: 'GN-ABC123',
    affiliation: 'Ginny Nana',
    currency: 'USD',
    value: 42.5,
    shipping: 5,
    tax: 2,
    coupon: 'SAVE10',
    items: [{ item_id: 'SKU-1', item_name: 'Nails', price: 20, quantity: 2 }],
  }])
})
