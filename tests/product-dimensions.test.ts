import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultProductDimensionOptions, productCardDimensions, productDimensionValues, productMatchesDimension, productUsesDimensionValue, uniqueLengthShapePairs, variantEditorOptions } from '../lib/product-dimensions'

test('integer variant dimensions accept product-level values instead of shared options', () => {
  assert.deepEqual(variantEditorOptions('integer', [{ value: 1, label: '1' }]), [])
  assert.deepEqual(variantEditorOptions('text', [{ value: 'glossy', label: 'Glossy' }]), [{ value: 'glossy', label: 'Glossy' }])
})
import { renderStudioDescription } from '../lib/studio-description-template'

test('keeps explicitly selected length and shape pairs without creating cross-pairs', () => {
  assert.deepEqual(uniqueLengthShapePairs([
    { length: 'short', shape: 'square' },
    { length: 'long', shape: 'oval' },
    { length: 'short', shape: 'square' },
  ]), [
    { length: 'short', shape: 'square' },
    { length: 'long', shape: 'oval' },
  ])
})

test('derives filters only from enabled variants when variants exist', () => {
  const products = [{ length: 'short, long', variants: [{ length: 'short' }, { length: 'long', enabled: false }] }]
  assert.deepEqual(productDimensionValues(products, 'length'), ['short'])
  assert.equal(productMatchesDimension(products[0], 'length', 'long'), false)
})

test('falls back to product dimensions for legacy products without variants', () => {
  const product = { shape: 'square, almond' }
  assert.deepEqual(productDimensionValues([product], 'shape'), ['square', 'almond'])
  assert.equal(productMatchesDimension(product, 'shape', 'almond'), true)
})

test('does not fall back to stale product dimensions when all variants are disabled', () => {
  const product = { length: 'short', variants: [{ length: 'short', enabled: false }] }
  assert.deepEqual(productDimensionValues([product], 'length'), [])
  assert.equal(productMatchesDimension(product, 'length', 'short'), false)
})

test('category values remain protected while any variant or legacy product field uses them', () => {
  assert.equal(productUsesDimensionValue({ variants: [{ length: 'medium', enabled: false }] }, 'length', 'medium'), true)
  assert.equal(productUsesDimensionValue({ shape: 'square, almond' }, 'shape', 'almond'), true)
  assert.equal(productUsesDimensionValue({ variants: [{ shape: 'oval' }] }, 'shape', 'square'), false)
  assert.deepEqual(defaultProductDimensionOptions.lengths.map(({ value }) => value), ['x-short', 'short', 'medium', 'long', 'x-long'])
})

test('shows unique enabled variant shapes and lengths on product cards', () => {
  assert.deepEqual(productCardDimensions({
    length: 'long', shape: 'coffin',
    variants: [{ shape: 'square', length: 'short' }, { shape: 'square', length: 'short' }, { shape: 'almond', length: 'medium' }, { shape: 'coffin', length: 'long', enabled: false }],
  }), ['square', 'almond', 'short', 'medium'])
  assert.deepEqual(productCardDimensions({ variants: [{ length: 'short', enabled: false }] }), [])
})

test('renders description templates and removes rows with unavailable dimensions', () => {
  assert.equal(renderStudioDescription('**{productName}**\n\nSizes: {availableSizes}\n\nShapes: {shape}', {
    productName: 'Summer', availableSizes: '', shape: 'Square, Almond',
  }), '**Summer**\n\nShapes: Square, Almond')
})

test('coffin is available alongside the other storefront shapes', () => {
  assert.ok(defaultProductDimensionOptions.shapes.some((option) => option.value === 'coffin'))
})
