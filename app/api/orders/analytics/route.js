import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@/payload.config'

const ORDER_NUMBER_PATTERN = /^GN-[A-F0-9]{24}$/
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Invalid origin.' }, { status: 403, headers: NO_STORE })
  }
  try {
    const body = await request.json().catch(() => ({}))
    const orderNumber = String(body.orderNumber || '').trim().toUpperCase()
    if (!ORDER_NUMBER_PATTERN.test(orderNumber)) {
      return NextResponse.json({ error: 'Invalid order number.' }, { status: 400, headers: NO_STORE })
    }

    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'orders',
      where: { orderNumber: { equals: orderNumber } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const order = result.docs[0]
    if (!order || order.paymentStatus !== 'paid') {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404, headers: NO_STORE })
    }

    return NextResponse.json({
      orderNumber: order.orderNumber,
      currency: /^[A-Z]{3}$/.test(String(order.currency || '')) ? order.currency : 'USD',
      total: Number(order.total) || 0,
      shipping: Number(order.shippingTotal) || 0,
      tax: Number(order.taxTotal) || 0,
      ...(order.promoCode ? { coupon: String(order.promoCode) } : {}),
      items: (order.items || []).map((item) => ({
        item_id: String(item.sku || (item.product ? `${item.product}-${item.variantId || ''}` : item.title || '')),
        item_name: String(item.title || 'Product'),
        ...(item.variant ? { item_variant: String(item.variant) } : {}),
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
        price: Number(item.unitPrice) || 0,
      })),
    }, { headers: NO_STORE })
  } catch (error) {
    console.error('Order analytics lookup failed:', error)
    return NextResponse.json({ error: 'Unable to load order analytics.' }, { status: 500, headers: NO_STORE })
  }
}
