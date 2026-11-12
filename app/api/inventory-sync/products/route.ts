import { randomUUID, timingSafeEqual } from 'node:crypto'
import config from '@payload-config'
import { getPayload } from 'payload'
import { storedProductPublishError } from '@/lib/product-validation'
import { getEnvironmentVariable } from '@/lib/environment-config'
import { prepareMediaUpload } from '@/lib/prepare-media-upload'
import { workbenchDraftFields } from '@/lib/workbench-draft'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function authorized(request: Request) {
  const expected = getEnvironmentVariable('QUICKCART_INVENTORY_SYNC_TOKEN') || ''
  if (Buffer.byteLength(expected) < 32) return false
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || ''
  const expectedBytes = Buffer.from(expected)
  const suppliedBytes = Buffer.from(supplied)
  return Boolean(expected) && expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes)
}

function error(message: string, status: number) {
  return Response.json({ error: message }, { status })
}

export async function GET(request: Request) {
  if (!authorized(request)) return error('Authentication required.', 401)
  const payload = await getPayload({ config })
  const params = new URL(request.url).searchParams
  const page = Math.max(1, Number(params.get('page')) || 1)
  const result = await payload.find({
    collection: 'products', page, limit: 100, depth: 0, overrideAccess: true,
    select: {
      sku: true, title: true, status: true, updatedAt: true,
      // Products.afterRead uses these fields to preserve its published-product behavior.
      publishedAt: true, createdAt: true, isNew: true,
      variants: { sku: true, length: true, shape: true, size: true, enabled: true },
    },
  })
  return Response.json({
    docs: result.docs.map((product: any) => ({
      id: String(product.id), sku: String(product.sku || ''), title: String(product.title || ''),
      status: product.status, updatedAt: product.updatedAt,
      variants: (Array.isArray(product.variants) ? product.variants : []).map((variant: any) => ({
        id: String(variant.id || ''), sku: String(variant.sku || ''), length: String(variant.length || ''),
        shape: String(variant.shape || ''), size: String(variant.size || ''), enabled: variant.enabled !== false,
      })),
    })),
    page: result.page, totalPages: result.totalPages, totalDocs: result.totalDocs,
  })
}

export async function PATCH(request: Request) {
  if (!authorized(request)) return error('Authentication required.', 401)
  const payload = await getPayload({ config })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return error('Invalid request body.', 400)
  const productID = typeof body.productID === 'string' ? body.productID : ''
  if (!productID || typeof body.updatedAt !== 'string') return error('Product ID and preview version are required.', 400)

  const original: any = await payload.findByID({ collection: 'products', id: productID, depth: 0, overrideAccess: true }).catch(() => null)
  if (!original) return error('Product not found.', 404)
  if (original.updatedAt !== body.updatedAt) return error('The product changed since preview. Refresh before applying.', 409)

  if (body.action === 'draft') {
    const updated = await payload.update({ collection: 'products', id: productID, data: { status: 'draft' }, depth: 0, overrideAccess: true })
    return Response.json({ productID: String(updated.id), updatedAt: updated.updatedAt, status: updated.status })
  }

  if (body.action === 'publish') {
    const hasImage = Boolean(original.featuredImage || (Array.isArray(original.gallery) && original.gallery.length))
    const message = storedProductPublishError({ ...original, hasImage })
    if (message) return error(message, 400)
    const updated = await payload.update({ collection: 'products', id: productID, data: { status: 'published' }, depth: 0, overrideAccess: true })
    return Response.json({ productID: String(updated.id), updatedAt: updated.updatedAt, status: updated.status })
  }

  if (body.action === 'variant-enabled') {
    const variantID = typeof body.variantID === 'string' ? body.variantID : ''
    if (!variantID || typeof body.enabled !== 'boolean' || !Array.isArray(original.variants)) {
      return error('Variant ID and enabled state are required.', 400)
    }
    const index = original.variants.findIndex((variant: any) => String(variant.id) === variantID)
    if (index < 0) return error('Variant not found.', 404)
    const variants = original.variants.map((variant: any, current: number) => current === index
      ? { ...variant, enabled: body.enabled }
      : variant)
    const updated = await payload.update({ collection: 'products', id: productID, data: { variants }, depth: 0, overrideAccess: true })
    return Response.json({ productID: String(updated.id), updatedAt: updated.updatedAt, variants: updated.variants })
  }

  return error('Unsupported action.', 400)
}

export async function POST(request: Request) {
  if (!authorized(request)) return error('Authentication required.', 401)
  const form = await request.formData().catch(() => null)
  const manifest = form?.get('product')
  if (!form || typeof manifest !== 'string' || manifest.length > 48_000) return error('商品草稿资料无效。', 400)
  let draft: ReturnType<typeof workbenchDraftFields>
  try { draft = workbenchDraftFields(JSON.parse(manifest)) }
  catch (cause) { return error(cause instanceof Error ? cause.message : '商品草稿资料无效。', 400) }
  const photos = form.getAll('photos')
  if (photos.length > 5 || photos.some((photo) => !(photo instanceof File) || photo.type !== 'image/jpeg' || photo.size < 1 || photo.size > 550_000)) {
    return error('最多可上传 5 张 JPEG 商品图，每张不得超过 550 KB。', 400)
  }

  const payload = await getPayload({ config })
  const findExisting = async () => (await payload.find({
    collection: 'products', where: { studioRequestID: { equals: draft.requestID } }, limit: 1, depth: 0, overrideAccess: true,
  })).docs[0]
  const existing = await findExisting()
  if (existing) return Response.json({ id: String(existing.id), existing: true })

  const mediaIDs: number[] = []
  const originalIDs: number[] = []
  const cleanup = async () => {
    await Promise.allSettled(mediaIDs.map((id) => payload.delete({ collection: 'media', id, overrideAccess: true })))
    await Promise.allSettled(originalIDs.map((id) => payload.delete({ collection: 'media-originals', id, overrideAccess: true })))
  }
  try {
    const marketing = await payload.findGlobal({ slug: 'marketing-settings', depth: 0, overrideAccess: true })
    for (const [index, photo] of photos.entries()) {
      if (!(photo instanceof File)) continue
      const name = `workbench-${randomUUID()}-${index + 1}.webp`
      const prepared = await prepareMediaUpload(photo, Number(marketing.webpQuality || 82), name)
      if (prepared.outputMimeType !== 'image/webp') throw new Error('无法转换选定的商品图。')
      const original = await payload.create({
        collection: 'media-originals',
        data: { title: `Original source: ${name}` },
        file: { data: prepared.original, mimetype: prepared.originalMimeType, name: name.replace(/\.webp$/, '.jpg'), size: prepared.original.length },
        overrideAccess: true,
      })
      originalIDs.push(original.id)
      const media = await payload.create({
        collection: 'media',
        data: { sourceOriginal: original.id, title: draft.title, altText: `${draft.title} product photo ${index + 1}`, studioTemporary: true },
        file: { data: prepared.output, mimetype: prepared.outputMimeType, name, size: prepared.output.length },
        overrideAccess: true,
        context: { skipMediaMetadata: true },
      })
      mediaIDs.push(media.id)
    }
    const product = await payload.create({
      collection: 'products',
      data: {
        title: draft.title, chineseName: draft.chineseName, slug: '',
        category: draft.category, brand: 'Ginny Nana', status: 'draft',
        descriptionMode: 'auto', seoTitleMode: 'auto', seoDescriptionMode: 'auto',
        studioRequestID: draft.requestID,
        ...(draft.price === undefined ? {} : { price: draft.price }),
        ...(draft.variants.length ? { variants: draft.variants } : {}),
        ...(mediaIDs.length ? { featuredImage: mediaIDs[0], gallery: mediaIDs } : {}),
      },
      overrideAccess: true,
    })
    await Promise.allSettled(mediaIDs.map((id) => payload.update({
      collection: 'media', id, data: { studioTemporary: false }, overrideAccess: true,
    })))
    return Response.json({ id: String(product.id), existing: false }, { status: 201 })
  } catch (cause) {
    const previous = await findExisting().catch(() => undefined)
    const ownsImages = previous && mediaIDs.includes(Number(previous.featuredImage))
    if (previous !== undefined && !ownsImages) await cleanup()
    if (previous) return Response.json({ id: String(previous.id), existing: true })
    console.error('[workbench-draft] creation failed', cause)
    return error('独立站未能创建商品草稿，请检查资料后重试。', 500)
  }
}
