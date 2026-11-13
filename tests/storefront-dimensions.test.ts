import test from 'node:test'
import assert from 'node:assert/strict'
import { filterOptionsWithProducts, usedDimensionValues } from '../lib/storefront-dimensions'

const options = ['square', 'coffin', 'oval', 'almond', 'round'].map((value) => ({ value, label: value }))

test('shape categories hide when no published product uses them', () => {
  const used = usedDimensionValues([{ variants: [{ shape: 'square', length: 'short' }] }], 'shape')
  assert.deepEqual(filterOptionsWithProducts(options, used).map((option) => option.value), ['square'])
})

test('shape categories appear once a product uses them', () => {
  const used = usedDimensionValues([
    { variants: [{ shape: 'square', length: 'short' }, { shape: 'coffin', length: 'short' }] },
  ], 'shape')
  assert.deepEqual(filterOptionsWithProducts(options, used).map((option) => option.value), ['square', 'coffin'])
})

test('disabled variants and product-level values follow the storefront rules', () => {
  const used = usedDimensionValues([
    { shape: 'oval', variants: [] },
    { variants: [{ shape: 'almond', enabled: false }, { shape: 'round', enabled: true }] },
  ], 'shape')
  assert.deepEqual([...used].sort(), ['oval', 'round'])
})
