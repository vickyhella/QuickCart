const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const lengths = ['x-short', 'short', 'medium', 'long', 'x-long']
const shapes = ['square', 'coffin', 'oval', 'almond', 'round']
const sizes = ['xs', 's', 'm', 'l']
const categories = ['press-on-nails', 'nail-care', 'accessories', 'mystery-box'] as const

export function workbenchDraftFields(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('商品草稿资料无效。')
  const body = value as Record<string, unknown>
  const productID = typeof body.productID === 'string' ? body.productID.toLowerCase() : ''
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const chineseName = typeof body.chineseName === 'string' ? body.chineseName.trim() : ''
  if (!uuid.test(productID) || !title || title.length > 200 || chineseName.length > 200) {
    throw new Error('请填写有效的主档编号和独立站商品名称。')
  }
  const category = categories.find((candidate) => candidate === (body.category ?? 'press-on-nails'))
  if (!category) throw new Error('请选择有效的独立站商品分类。')
  const price = body.price
  if (price !== undefined && (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 100000)) {
    throw new Error('请输入有效的美元售价。')
  }
  if (!Array.isArray(body.variants) || body.variants.length > 100) throw new Error('独立站规格数量无效。')
  const keys = new Set<string>()
  const variants = body.variants.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('独立站规格资料无效。')
    const row = entry as Record<string, unknown>
    const { length, shape, size, stock } = row
    if (typeof length !== 'string' || typeof shape !== 'string' ||
        (category === 'mystery-box' ? Boolean(length || shape) : !lengths.includes(length) || !shapes.includes(shape)) ||
        typeof size !== 'string' || !sizes.includes(size) ||
        typeof stock !== 'number' || !Number.isSafeInteger(stock) || stock < 0 || stock > 100000) {
      throw new Error('请核对长度、甲型、尺码和独立站可售量。')
    }
    const key = [length, shape, size].join('/')
    if (keys.has(key)) throw new Error('同一长度、甲型和尺码只能提交一条。')
    keys.add(key)
    return { length, shape, size: size as 'xs' | 's' | 'm' | 'l', stock, trackStock: true, enabled: true }
  })
  return { requestID: `workbench:${productID}`, title, chineseName, category, price: price as number | undefined, variants }
}
