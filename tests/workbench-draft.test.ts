import test from 'node:test'
import assert from 'node:assert/strict'
import { workbenchDraftFields } from '../lib/workbench-draft'

const masterID = '691c405a-d893-42af-93fa-8d98c1bbf954'
const size = { length: 'short', shape: 'square', size: 's', stock: 0 }
const form = { productID: masterID, title: '  Nail Sample  ', chineseName: '样品', variants: [size] }

test('validates Workbench draft fields and keeps the import key stable', () => {
  const result = workbenchDraftFields({ ...form, price: 39, status: 'published', supplierName: 'Private' })
  assert.deepEqual(result, {
    requestID: `workbench:${masterID}`, title: 'Nail Sample', chineseName: '样品', category: 'press-on-nails', price: 39,
    variants: [{ ...size, trackStock: true, enabled: true }],
  })
  assert.equal(workbenchDraftFields({ ...form, title: 'Different name', variants: [] }).requestID, result.requestID)
})

test('rejects invalid prices, duplicated dimensions, and invented stock', () => {
  assert.throws(() => workbenchDraftFields({ ...form, price: '59.9' }), /美元售价/)
  assert.throws(() => workbenchDraftFields({ ...form, variants: [size, { ...size, stock: 1 }] }), /只能提交一条/)
  assert.throws(() => workbenchDraftFields({ ...form, variants: [{ ...size, stock: -1 }] }), /可售量/)
  assert.equal(workbenchDraftFields({ ...form, variants: [{ ...size, shape: 'coffin' }] }).variants[0].shape, 'coffin')
  assert.throws(() => workbenchDraftFields({ ...form, variants: [{ ...size, shape: 'stiletto' }] }), /甲型/)
})

test('respects the selected storefront category and size-only mystery box rules', () => {
  assert.equal(workbenchDraftFields({ ...form, category: 'accessories', variants: [] }).category, 'accessories')
  assert.throws(() => workbenchDraftFields({ ...form, category: 'other' }), /商品分类/)
  assert.throws(() => workbenchDraftFields({ ...form, category: 'mystery-box' }), /甲型/)
  assert.equal(workbenchDraftFields({ ...form, category: 'mystery-box', variants: [{ ...size, length: '', shape: '' }] }).variants.length, 1)
})
