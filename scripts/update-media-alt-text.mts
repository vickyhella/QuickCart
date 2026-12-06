import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const apply = process.argv.includes('--apply')
process.env.NODE_ENV = 'production'
process.env.QUICKCART_ENVIRONMENT ||= 'production'

const { getPayload } = await import('payload')
const { default: config } = await import('../payload.config')

const payload = await getPayload({ config })

const repoRoot = join(import.meta.dirname, '..', '..')
const dataRoot = join(repoRoot, 'auto-content-delivery', 'data', 'inventory-sync', 'staging')
const sourceCSV = join(dataRoot, 'quickcart-shape-rename-final.csv')
const planPath = join(dataRoot, 'quickcart-media-alt-plan.json')
const backupPath = join(dataRoot, 'quickcart-media-alt-before.json')

const rows = readFileSync(sourceCSV, 'utf8')
  .split(/\r?\n/)
  .slice(1)
  .filter(Boolean)
  .map((line) => {
    const cells = []
    let current = ''
    let quoted = false
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index]
      if (char === '"') {
        if (quoted && line[index + 1] === '"') { current += '"'; index += 1 }
        else quoted = !quoted
      } else if (char === ',' && !quoted) { cells.push(current); current = '' }
      else current += char
    }
    cells.push(current)
    return cells
  })

const productIDs = [...new Set(rows.map((cells) => Number(cells[1])).filter(Number.isFinite))]
console.log(`Affected products in correction list: ${productIDs.length}`)

const products = await payload.find({
  collection: 'products',
  where: { id: { in: productIDs } },
  limit: 200,
  depth: 2,
  pagination: false,
  overrideAccess: true,
})

const allProducts = await payload.find({
  collection: 'products',
  limit: 1000,
  depth: 0,
  pagination: false,
  overrideAccess: true,
})

const relationID = (value: any) => String(value && typeof value === 'object' ? value.id : value ?? '')
const mediaUsage = new Map<string, Set<string>>()
for (const product of allProducts.docs as any[]) {
  const ids = [relationID(product.featuredImage), ...(Array.isArray(product.gallery) ? product.gallery.map(relationID) : [])].filter(Boolean)
  for (const id of ids) {
    if (!mediaUsage.has(id)) mediaUsage.set(id, new Set())
    mediaUsage.get(id)!.add(String(product.id))
  }
}

const marketing = await payload.findGlobal({ slug: 'marketing-settings', depth: 0, overrideAccess: true }) as any
const template = String(marketing?.imageAltTemplate || '{brand} {productName} press-on nails in {length} length and {shape} shape')
const render = (product: any) => {
  const values: Record<string, string> = {
    brand: String(product.brand || 'Ginny Nana'),
    productType: String(product.category || 'press-on-nails').replaceAll('-', ' '),
    productName: String(product.title || ''),
    length: String(product.length || ''),
    shape: String(product.shape || ''),
    size: '',
  }
  return template
    .replace(/\{(brand|productType|productName|length|shape|size)\}/g, (_, token) => values[token] || '')
    .replace(/\s+/g, ' ')
    .trim()
}

const affectedNoSquare = new Set<string>()
for (const product of products.docs as any[]) {
  const shapes = new Set<string>((product.variants || []).map((variant: any) => String(variant.shape || '')))
  if (!shapes.has('square')) affectedNoSquare.add(String(product.id))
}

const plan: any[] = []
const manual: any[] = []
for (const product of products.docs as any[]) {
  const pid = String(product.id)
  if (!affectedNoSquare.has(pid)) continue
  const mediaIDs = [...new Set([relationID(product.featuredImage), ...(Array.isArray(product.gallery) ? product.gallery.map(relationID) : [])].filter(Boolean))]
  for (const mediaID of mediaIDs) {
    const media = await payload.findByID({ collection: 'media', id: mediaID, depth: 0, overrideAccess: true }).catch(() => null) as any
    if (!media) { manual.push({ productID: pid, mediaID, reason: 'media missing' }); continue }
    const oldAlt = String(media.altText || '')
    if (!/\bsquare\b/i.test(oldAlt)) continue
    if (!oldAlt.toLowerCase().includes(String(product.title || '').toLowerCase())) {
      manual.push({ productID: pid, mediaID, oldAlt, reason: 'alt text does not contain product title; review manually' })
      continue
    }
    const users = [...(mediaUsage.get(String(mediaID)) || new Set())]
    if (users.some((id) => !affectedNoSquare.has(id))) {
      manual.push({ productID: pid, mediaID, oldAlt, users, reason: 'media shared with a product that still has square variants' })
      continue
    }
    const newAlt = render(product)
    if (newAlt === oldAlt) continue
    plan.push({ productID: pid, product: product.title, mediaID: String(mediaID), oldAlt, newAlt })
  }
}

writeFileSync(planPath, JSON.stringify({ apply, plan, manual }, null, 2))
console.log(`Planned media updates: ${plan.length}`)
console.log(`Manual review: ${manual.length}`)
for (const item of plan.slice(0, 8)) console.log(`- ${item.product} [${item.mediaID}]\n  old: ${item.oldAlt}\n  new: ${item.newAlt}`)
if (manual.length) for (const item of manual.slice(0, 8)) console.log(`! ${item.productID} [${item.mediaID}] ${item.reason}`)

if (!apply) {
  console.log(`Dry run only. Plan written to ${planPath}. Add --apply to write.`)
  process.exit(0)
}

const backup = plan.map(({ productID, mediaID, oldAlt }) => ({ productID, mediaID, altText: oldAlt }))
writeFileSync(backupPath, JSON.stringify(backup, null, 2))
let updated = 0
for (const item of plan) {
  try {
    await payload.update({ collection: 'media', id: item.mediaID, data: { altText: item.newAlt }, depth: 0, overrideAccess: true })
    updated += 1
    if (updated % 10 === 0) console.log(`Updated ${updated}/${plan.length}...`)
  } catch (error) {
    console.error(`Failed media ${item.mediaID}:`, error)
  }
}
console.log(JSON.stringify({ apply, planned: plan.length, updated, manual: manual.length, backupPath }, null, 2))
process.exit(0)
