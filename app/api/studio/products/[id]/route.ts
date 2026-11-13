import { isAdminUser } from '@/lib/admin-access'
import config from '@payload-config'
import { getPayload } from 'payload'
import { mergeProductVariants } from '@/lib/merge-product-variants'
import { productPublishError } from '@/lib/product-validation'
import { resolveStudioProductMedia } from '@/lib/studio-product-media'
import { getEnvironmentVariable } from '@/lib/environment-config'
import { toEditorPriceFields, toStoredPriceFields } from '@/lib/product-pricing'
import { validateProductVariantAttributes } from '@/lib/product-variant-attributes'
import { getProductColor, withoutProductColorVariantAttribute } from '@/lib/product-color'

const error = (message: string, status = 400) => Response.json({ error: message }, { status })
const relationID = (value: any) => String(value && typeof value === 'object' ? value.id : value ?? '')
const mediaQueryID = (id: string) => /^\d+$/.test(id) ? Number(id) : id
const lengths = ['x-short', 'short', 'medium', 'long', 'x-long']
const shapes = ['square', 'coffin', 'oval', 'almond', 'round']
const sizesAllowed = ['xs', 's', 'm', 'l']

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return error('Authentication required.', 401)
  try {
    const { id } = await context.params
    const product: any = await payload.findByID({ collection: 'products', id, depth: 1, overrideAccess: false, user })
    const variants = Array.isArray(product.variants) ? product.variants : []
    const active = variants.filter((variant: any) => variant.enabled !== false)
    const combinations = [...new Map(active.map((variant: any) => [`${variant.length}|${variant.shape}`, { length: variant.length, shape: variant.shape }])).values()]
    const sizes = [...new Set(active.map((variant: any) => String(variant.size || 's')))]
    const mediaIDs = [...new Set([product.featuredImage, ...(Array.isArray(product.gallery) ? product.gallery : []), ...variants.map((variant: any) => variant.image)].map(relationID).filter(Boolean))]
    const mediaResult = mediaIDs.length ? await payload.find({
      collection: 'media', where: { id: { in: mediaIDs.map(mediaQueryID) } }, limit: mediaIDs.length, depth: 0, overrideAccess: false, user,
    }) : { docs: [] }
    const mediaByID = new Map<string, any>(mediaResult.docs.map((item: any) => [String(item.id), item] as [string, any]))
    const media = mediaIDs.flatMap((mediaID) => {
      const item = mediaByID.get(mediaID)
      return item ? [item] : []
    })
    const resolvedMedia = await resolveStudioProductMedia(media, { r2PublicURL: getEnvironmentVariable('R2_PUBLIC_URL'), requestURL: request.url })
    const pricing = toEditorPriceFields(product)
    return Response.json({
      id: product.id, updatedAt: product.updatedAt, title: product.title, chineseName: product.chineseName || '', category: product.category, color: getProductColor(product), price: pricing.price ?? '', salePrice: pricing.salePrice ?? '', status: product.status,
      supplierSKU: product.supplierSKU || '', suppliers: (product.suppliers || []).map(relationID), purchaseURL: product.purchaseURL || '',
      descriptionMode: product.descriptionMode || 'auto', description: product.description || '', seoTitleMode: product.seoTitleMode || 'auto', seoTitle: product.seoTitle || '', seoDescriptionMode: product.seoDescriptionMode || 'auto', seoDescription: product.seoDescription || '',
      media: resolvedMedia.media.map((item) => ({ ...item, existing: true })), unavailableMediaCount: resolvedMedia.unavailableCount,
      combinations, sizes, variants: variants.map((variant: any) => {
        const pricing = toEditorPriceFields(variant, product)
        return { key: `${variant.length}|${variant.shape}|${variant.size}`, id: variant.id, sku: variant.sku, length: variant.length, shape: variant.shape, size: variant.size, attributes: withoutProductColorVariantAttribute(variant.attributes || {}), stock: variant.stock ?? 10, enabled: variant.enabled !== false, price: pricing.price ?? '', salePrice: pricing.salePrice ?? '', image: relationID(variant.image) || '', supplierSKU: variant.supplierSKU || '', suppliers: (variant.suppliers || []).map(relationID), purchaseURL: variant.purchaseURL || '' }
      }),
    })
  } catch {
    return error('Product not found.', 404)
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!isAdminUser(user)) return error('Authentication required.', 401)
  const { id } = await context.params
  let body: any
  try { body = await request.json() } catch { return error('Invalid request body.') }

  try {
    const original: any = await payload.findByID({ collection: 'products', id, depth: 0, overrideAccess: false, user })
    const productDimensions: any = await payload.findGlobal({ slug: 'product-dimensions', overrideAccess: false, user }).catch(() => null)
    if (body.updatedAt !== original.updatedAt) return error('This product changed since you opened it. Reload it before saving to avoid overwriting newer inventory or edits.', 409)
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    if (!title) return error('Product name is required.')
    const price = body.price === '' || body.price == null ? undefined : Number(body.price)
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) return error('Price must be a valid non-negative number.')
    const salePrice = body.salePrice === '' || body.salePrice == null ? undefined : Number(body.salePrice)
    if (salePrice !== undefined && (!Number.isFinite(salePrice) || salePrice < 0 || price === undefined || salePrice >= price)) return error('Sale price must be a valid amount lower than Price.')
    const categories = ['press-on-nails', 'nail-care', 'accessories', 'mystery-box']
    if (!categories.includes(body.category)) return error('Choose a valid product category.')
    const purchaseURL = typeof body.purchaseURL === 'string' ? body.purchaseURL.trim() : ''
    if (purchaseURL) {
      try { if (!['http:', 'https:'].includes(new URL(purchaseURL).protocol)) throw new Error() }
      catch { return error('Purchase URL must be a valid HTTP or HTTPS URL.') }
    }
    const supplierIDs: number[] = Array.isArray(body.suppliers) ? Array.from(new Set<number>((body.suppliers as unknown[]).map(Number))) : []
    const rowSupplierIDs: number[] = Array.isArray(body.variants) ? (body.variants as any[]).flatMap((row) => Array.isArray(row.suppliers) ? (row.suppliers as unknown[]).map(Number) : []) : []
    const allSupplierIDs: number[] = [...new Set([...supplierIDs, ...rowSupplierIDs])]
    const supplierDocs = allSupplierIDs.length ? await payload.find({ collection: 'suppliers', where: { id: { in: allSupplierIDs } }, limit: allSupplierIDs.length, depth: 0, overrideAccess: true }) : { docs: [] }
    if (supplierDocs.docs.length !== allSupplierIDs.length) return error('Choose valid suppliers.')

    const mediaIDs: string[] = Array.isArray(body.mediaIDs) ? [...new Set<string>(body.mediaIDs.map((value: unknown) => String(value)))] : []
    if (mediaIDs.length) {
      const found = await payload.find({ collection: 'media', where: { id: { in: mediaIDs } }, limit: 100, depth: 0, overrideAccess: true })
      if (found.docs.length !== mediaIDs.length || found.docs.some((media) => media.mimeType !== 'image/webp')) return error('All product images must be WebP files.')
    }
    const combinations = Array.isArray(body.combinations) ? body.combinations : []
    const sizes = Array.isArray(body.sizes) ? [...new Set(body.sizes.map(String))] : []
    const sizeOnly = body.category === 'mystery-box'
    if (combinations.some((item: any) => sizeOnly ? Boolean(item.length || item.shape) : !lengths.includes(String(item.length)) || !shapes.includes(String(item.shape))) || sizes.some((size: string) => !sizesAllowed.includes(size))) return error('Choose valid length, shape, and size combinations.')

    const oldVariants = Array.isArray(original.variants) ? original.variants : []
    const rows = Array.isArray(body.variants) ? body.variants : []
    const selectedVariants: any[] = []
    const used = new Set<string>()
    for (const row of rows) {
      const key = `${row.length}|${row.shape}|${row.size}`
      if ((sizeOnly ? Boolean(row.length || row.shape) : !lengths.includes(String(row.length)) || !shapes.includes(String(row.shape))) || !sizesAllowed.includes(String(row.size)) || used.has(key)) return error('Invalid or duplicate variant combination.')
      used.add(key)
      if (!combinations.some((item: any) => `${item.length}|${item.shape}` === `${row.length}|${row.shape}`) || !sizes.includes(String(row.size))) return error('Variant rows must match selected combinations and sizes.')
      const stock = Number(row.stock)
      const variantPrice = row.price === '' || row.price == null ? null : Number(row.price)
      if (!Number.isSafeInteger(stock) || stock < 0 || (variantPrice !== null && (!Number.isFinite(variantPrice) || variantPrice < 0))) return error('Variant stock and price must be valid non-negative numbers.')
      const variantSalePrice = row.salePrice === '' || row.salePrice == null ? null : Number(row.salePrice)
      const variantBasePrice = variantPrice ?? price
      if (variantSalePrice !== null && (!Number.isFinite(variantSalePrice) || variantSalePrice < 0 || variantBasePrice === undefined || variantSalePrice >= variantBasePrice)) return error('Variant Sale price must be lower than Price.')
      const imageID = row.image ? String(row.image) : ''
      if (imageID && !mediaIDs.includes(imageID)) return error('Variant images must be selected from this product’s gallery.')
      const variantPurchaseURL = String(row.purchaseURL || '').trim()
      if (variantPurchaseURL) {
        try { if (!['http:', 'https:'].includes(new URL(variantPurchaseURL).protocol)) throw new Error() }
        catch { return error('Variant purchase URLs must be valid HTTP or HTTPS URLs.') }
      }
      const previous = oldVariants.find((old: any) => old.length === row.length && old.shape === row.shape && old.size === row.size)
      const attributes = validateProductVariantAttributes(withoutProductColorVariantAttribute(row.attributes ?? previous?.attributes), productDimensions?.dimensions)
      selectedVariants.push({ length: row.length, shape: row.shape, size: row.size, attributes, stock, trackStock: true, enabled: row.enabled !== false, price: variantPrice, salePrice: variantSalePrice, image: imageID ? Number(imageID) : null, suppliers: Array.isArray(row.suppliers) ? row.suppliers.map(Number) : [], supplierSKU: String(row.supplierSKU || '').trim(), purchaseURL: variantPurchaseURL })
    }
    if (rows.length !== combinations.length * sizes.length) return error('Variant rows must match selected combinations and sizes.')
    const action = body.action === 'publish' ? 'publish' : 'save'
    if (action === 'publish') {
      const message = productPublishError({ title, category: body.category, price, salePrice, hasImage: mediaIDs.length > 0, variants: selectedVariants })
      if (message) return error(message)
    }
    const storedVariants = selectedVariants.map(({ price: variantPrice, salePrice: variantSalePrice, ...variant }) => {
      const old = oldVariants.find((old: any) => old.length === variant.length && old.shape === variant.shape && old.size === variant.size)
      const prices = toStoredPriceFields({ price: variantPrice ?? (variantSalePrice != null ? price : null), salePrice: variantSalePrice }, old, original)
      return { ...variant, ...prices }
    })

    // 取消的组合：无库存且没有订单引用时真正删除，避免留下只有后台可见的停用规格。
    const selectedKeys = new Set(selectedVariants.map((variant: any) => `${variant.length}|${variant.shape}|${variant.size}`))
    const removable = new Set<string>()
    for (const variant of oldVariants as any[]) {
      if (variant.id == null || selectedKeys.has(`${variant.length}|${variant.shape}|${variant.size}`)) continue
      if (Number(variant.stock || 0) > 0) continue
      const referenced = await payload.find({
        collection: 'orders',
        where: { 'items.variantId': { equals: String(variant.id) } },
        limit: 1, depth: 0, overrideAccess: true,
      }).catch(() => null)
      if (referenced && referenced.totalDocs === 0) removable.add(String(variant.id))
    }

    const updated: any = await payload.update({
      collection: 'products', id,
      data: {
        title, chineseName: String(body.chineseName || '').trim(), category: body.category, color: String(body.color || '').trim(), ...toStoredPriceFields({ price, salePrice }, original),
        supplierSKU: String(body.supplierSKU || '').trim(), suppliers: supplierIDs, purchaseURL,
        descriptionMode: body.descriptionMode === 'custom' ? 'custom' : 'auto', ...(body.descriptionMode === 'custom' ? { description: String(body.description || '') } : {}),
        seoTitleMode: body.seoTitleMode === 'custom' ? 'custom' : 'auto', seoDescriptionMode: body.seoDescriptionMode === 'custom' ? 'custom' : 'auto',
        ...(body.seoTitleMode === 'custom' ? { seoTitle: String(body.seoTitle || '') } : {}), ...(body.seoDescriptionMode === 'custom' ? { seoDescription: String(body.seoDescription || '') } : {}),
        featuredImage: mediaIDs[0] ? Number(mediaIDs[0]) : null, gallery: mediaIDs.map(Number), variants: mergeProductVariants(oldVariants, storedVariants, removable),
        status: action === 'publish' ? 'published' : original.status,
      },
      overrideAccess: false, user,
    })
    const previouslyOwnedMedia = await payload.find({ collection: 'media', where: { product: { equals: String(id) } }, limit: 1000, depth: 0, overrideAccess: true })
    await Promise.all(previouslyOwnedMedia.docs.filter((media) => !mediaIDs.includes(String(media.id))).map((media) => payload.update({ collection: 'media', id: media.id, data: { product: null }, overrideAccess: true }).catch(() => undefined)))
    if (mediaIDs.length) await Promise.all(mediaIDs.map((mediaID) => payload.update({ collection: 'media', id: mediaID, data: { studioTemporary: false }, overrideAccess: true }).catch(() => undefined)))
    return Response.json({ id: updated.id, updatedAt: updated.updatedAt })
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes('To publish')) return error(cause.message)
    return error(cause instanceof Error ? cause.message : 'Could not save product.', 500)
  }
}
