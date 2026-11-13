import { timingSafeEqual } from 'node:crypto'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getEnvironmentVariable } from '@/lib/environment-config'
export const dynamic = 'force-dynamic'
const allowedShapes = ['square', 'coffin', 'oval', 'almond', 'round']
function authorized(request: Request) {
  const expected = getEnvironmentVariable('QUICKCART_INVENTORY_SYNC_TOKEN') || ''
  if (Buffer.byteLength(expected) < 32) return false
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || ''
  const expectedBytes = Buffer.from(expected)
  const suppliedBytes = Buffer.from(supplied)
  return Boolean(expected) && expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes)
}
// 一次性甲型改名：只改 variant.shape，保留 id、SKU、价格、库存、关联。
// 每条都校验当前值，返回改名前的值，便于回滚。
export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: '访问令牌无效或已过期。' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const items: any[] = Array.isArray(body?.items) ? body.items : []
  if (!items.length || items.length > 500) return Response.json({ error: '规格改名清单无效。' }, { status: 400 })
  const byProduct = new Map<string, any[]>()
  for (const item of items) {
    const productID = String(item?.productID || '')
    const variantID = String(item?.variantID || '')
    const from = String(item?.from || '')
    const to = String(item?.to || '')
    if (!productID || !variantID || !allowedShapes.includes(from) || !allowedShapes.includes(to) || from === to) {
      return Response.json({ error: '规格改名资料无效。' }, { status: 400 })
    }
    byProduct.set(productID, [...(byProduct.get(productID) || []), { variantID, from, to }])
  }
  const payload = await getPayload({ config })
  let updated = 0
  const skipped: { variantID: string; reason: string }[] = []
  const previous: { productID: string; variantID: string; shape: string }[] = []
  for (const [productID, changes] of byProduct) {
    const product: any = await payload.findByID({ collection: 'products', id: productID, depth: 0, overrideAccess: true }).catch(() => null)
    if (!product) {
      for (const change of changes) skipped.push({ variantID: change.variantID, reason: '商品不存在' })
      continue
    }
    const variants = Array.isArray(product.variants) ? product.variants.map((variant: any) => ({ ...variant })) : []
    let changed = false
    for (const change of changes) {
      const target = variants.find((variant: any) => String(variant.id) === change.variantID)
      if (!target || target.shape !== change.from) {
        skipped.push({ variantID: change.variantID, reason: '规格已变化' })
        continue
      }
      previous.push({ productID, variantID: change.variantID, shape: target.shape })
      target.shape = change.to
      updated++
      changed = true
    }
    if (changed) {
      await payload.update({ collection: 'products', id: productID, data: { variants }, overrideAccess: true })
    }
  }
  return Response.json({ updated, skipped, previous })
}
