'use client'
import { toEditorPriceFields, toStoredPriceFields, type PriceFields } from '@/lib/product-pricing'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { uniqueLengthShapePairs } from '@/lib/product-dimensions'
import { matchesProductBulkFilters } from '@/lib/product-bulk-filters'
import { ProductWorkspaceTabs } from './ProductWorkspaceTabs'

type Product = Record<string, unknown> & PriceFields & { id: string | number; variants?: (Omit<ProductVariant, 'salePrice'> & PriceFields)[] }
type Media = { id: string | number; filename?: string | null; title?: string | null; mimeType?: string | null; url?: string | null }
type SupplierOption = { id: string | number; name: string }
type ProductVariant = {
  id?: string
  sku: string
  length: string
  shape: string
  size: string
  price?: number | null
  salePrice?: number | null
  gtin?: string
  mpn?: string
  supplierSKU?: string
  purchaseURL?: string
  suppliers?: Array<string | number | { id: string | number }> | string
  image?: string | number | Media | null
  stock: number
  trackStock: boolean
  enabled: boolean
}
type ColumnKey =
  | 'title'
  | 'chineseName'
  | 'slug'
  | 'sku'
  | 'supplierSKU'
  | 'suppliers'
  | 'purchaseURL'
  | 'description'
  | 'price'
  | 'salePrice'
  | 'category'
  | 'length'
  | 'shape'
  | 'featuredImage'
  | 'gallery'
  | 'variants'
  | 'brand'
  | 'material'
  | 'color'
  | 'gender'
  | 'ageGroup'
  | 'condition'
  | 'adult'
  | 'multipack'
  | 'gtin'
  | 'mpn'
  | 'googleProductCategory'
  | 'status'
  | 'isNew'
  | 'newBadgeStatus'
  | 'createdAt'
  | 'publishedAt'
  | 'isBestSeller'
  | 'seoTitle'
  | 'seoDescription'
  | 'seoCanonicalUrl'
  | 'seoNoIndex'
  | 'shippingWeight'

type GridRow = Record<ColumnKey, string> & { id: string; featuredImageURL: string; resolvedFeaturedImageID: string; originalPricing?: PriceFields & { variants?: Product['variants'] } }

const columns: Array<{ key: ColumnKey; label: string; width: number; multiline?: boolean; readOnly?: boolean }> = [
  { key: 'title', label: 'Title', width: 190 },
  { key: 'chineseName', label: 'Chinese Name (internal)', width: 190 },
  { key: 'slug', label: 'Slug', width: 180 },
  { key: 'sku', label: 'SKU', width: 140 },
  { key: 'supplierSKU', label: 'Legacy Supplier SKU', width: 160 },
  { key: 'suppliers', label: 'Suppliers (IDs or names separated by ;)', width: 260 },
  { key: 'purchaseURL', label: 'Product Purchase URL (admin only)', width: 260 },
  { key: 'description', label: 'Description', width: 280, multiline: true },
  { key: 'price', label: 'Price', width: 100 },
  { key: 'salePrice', label: 'Sale price', width: 120 },
  { key: 'category', label: 'Category', width: 150 },
  { key: 'length', label: 'Length', width: 130 },
  { key: 'shape', label: 'Shape', width: 110 },
  { key: 'featuredImage', label: 'Featured image (Media ID or filename)', width: 245 },
  { key: 'gallery', label: 'Gallery (IDs or filenames separated by ;)', width: 270 },
  { key: 'variants', label: 'Variants (JSON)', width: 380, multiline: true },
  { key: 'brand', label: 'Brand', width: 140 },
  { key: 'material', label: 'Material', width: 150 },
  { key: 'color', label: 'Color', width: 130 },
  { key: 'gender', label: 'Gender', width: 100 },
  { key: 'ageGroup', label: 'Age group', width: 120 },
  { key: 'condition', label: 'Condition', width: 120 },
  { key: 'adult', label: 'Adult (true/false)', width: 130 },
  { key: 'multipack', label: 'Multipack', width: 100 },
  { key: 'gtin', label: 'GTIN', width: 140 },
  { key: 'mpn', label: 'MPN', width: 140 },
  { key: 'googleProductCategory', label: 'Google category', width: 190 },
  { key: 'seoTitle', label: 'SEO title', width: 200 },
  { key: 'seoDescription', label: 'SEO description', width: 260, multiline: true },
  { key: 'seoCanonicalUrl', label: 'SEO canonical URL', width: 240 },
  { key: 'seoNoIndex', label: 'SEO no index (true/false)', width: 170 },
  { key: 'shippingWeight', label: 'Shipping weight (kg)', width: 160 },
  { key: 'status', label: 'Status (draft/published)', width: 170 },
  { key: 'isNew', label: 'New (true/false)', width: 130 },
  { key: 'newBadgeStatus', label: 'Storefront New status', width: 190, readOnly: true },
  { key: 'createdAt', label: 'Created date', width: 185, readOnly: true },
  { key: 'publishedAt', label: 'Published date', width: 185, readOnly: true },
  { key: 'isBestSeller', label: 'Best seller (true/false)', width: 160 },
]
const PAGE_SIZES = [10, 25, 50, 100]
const COLUMN_PREFERENCE_VERSION = 'published-date-columns-v4'
const NEWNESS_DIAGNOSTIC_COLUMNS: ColumnKey[] = ['newBadgeStatus', 'createdAt', 'publishedAt']

const cellValue = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function mediaID(value: unknown): string {
  if (value && typeof value === 'object' && 'id' in value) return String((value as Media).id)
  return cellValue(value)
}

function formatSpreadsheetDate(value: unknown): string {
  if (typeof value !== 'string' || !value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function toGridRow(product: Product): GridRow {
  const row = {} as GridRow
  const pricing = toEditorPriceFields(product)
  for (const column of columns) {
    const value = column.key === 'price' || column.key === 'salePrice' ? pricing[column.key] : product[column.key]
    if (column.key === 'newBadgeStatus') {
      row[column.key] = product.status !== 'published'
        ? 'Not published'
        : typeof product.storefrontNewStatus === 'string'
          ? product.storefrontNewStatus
          : product.isNew ? 'Manual' : 'Unknown'
    } else if (column.key === 'createdAt' || column.key === 'publishedAt') row[column.key] = formatSpreadsheetDate(value)
    else if (column.key === 'featuredImage') row[column.key] = mediaID(value)
    else if (column.key === 'gallery' || column.key === 'suppliers') {
      row[column.key] = Array.isArray(value) ? value.map(mediaID).join('; ') : ''
    } else if (column.key === 'variants') {
      row[column.key] = JSON.stringify((product.variants || []).map(({ compareAtPrice, ...variant }) => ({ ...variant, suppliers: (Array.isArray(variant.suppliers) ? variant.suppliers : []).map((supplier: any) => mediaID(supplier)), ...toEditorPriceFields({ ...variant, compareAtPrice }, product) })), null, 2)
    } else if (column.key === 'isNew' || column.key === 'isBestSeller' || column.key === 'adult' || column.key === 'seoNoIndex') {
      row[column.key] = value ? 'true' : 'false'
    } else if (column.key === 'material') {
      row[column.key] = cellValue(value) || 'ABS Plastic'
    } else if (column.key === 'gender') {
      row[column.key] = cellValue(value) || 'unisex'
    } else if (column.key === 'ageGroup') {
      row[column.key] = cellValue(value) || 'adult'
    } else if (column.key === 'condition') {
      row[column.key] = cellValue(value) || 'new'
    } else if (column.key === 'googleProductCategory') {
      row[column.key] = cellValue(value) || 'Health & Beauty > Personal Care > Cosmetics > Nail Care > False Nails'
    } else row[column.key] = cellValue(value)
  }
  row.id = String(product.id)
  row.originalPricing = { price: product.price, compareAtPrice: product.compareAtPrice, variants: product.variants }
  const featuredImage = product.featuredImage && typeof product.featuredImage === 'object' ? product.featuredImage as Media : null
  row.featuredImageURL = featuredImage?.url || ''
  row.resolvedFeaturedImageID = featuredImage?.id === undefined ? '' : String(featuredImage.id)
  return row
}

function getFeaturedImageURL(row: GridRow, media: Media[]) {
  const item = media.find((entry) => String(entry.id) === row.featuredImage || entry.filename === row.featuredImage)
  if (item?.url) return item.url
  return row.featuredImage === row.resolvedFeaturedImageID ? row.featuredImageURL : ''
}

function parseTSV(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]
    if (char === '"') {
      if (quoted && input[i + 1] === '"') {
        value += '"'
        i += 1
      } else quoted = !quoted
    } else if (char === '\t' && !quoted) {
      row.push(value)
      value = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[i + 1] === '\n') i += 1
      row.push(value)
      rows.push(row)
      row = []
      value = ''
    } else value += char
  }

  row.push(value)
  if (row.some((cell) => cell.length > 0) || rows.length === 0) rows.push(row)
  return rows
}

function serializeTSV(rows: GridRow[]): string {
  const quote = (value: string) => /[\t\r\n"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
  return [columns.map((column) => quote(column.label)).join('\t'), ...rows.map((row) =>
    columns.map((column) => quote(row[column.key])).join('\t'),
  )].join('\n')
}

function resolveMedia(value: string, media: Media[]): string | number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const match = media.find((item) => String(item.id) === trimmed || item.filename === trimmed)
  return match?.id ?? trimmed
}

function parseBoolean(value: string): boolean {
  return ['true', '1', 'yes', 'y', '✓'].includes(value.trim().toLowerCase())
}

function getVariantSKU(row: GridRow, shape: string, length: string, size: string, shapeValues: string[], lengthValues: string[]) {
  const productCode = /^\d{4}$/.test(row.sku) ? row.sku : String(row.id).replace(/\D/g, '').padStart(4, '0').slice(-4)
  const lengthCodes: Record<string, string> = { 'x-short': '01', short: '02', medium: '03', long: '04', 'x-long': '05' }
  const shapeCodes: Record<string, string> = { square: '01', oval: '02', almond: '03', round: '04' }
  const customCode = (value: string, known: Record<string, string>, values: string[]) => known[value] || String(50 + [...new Set(values.filter((item) => !known[item]))].sort().indexOf(value)).padStart(2, '0')
  const sizeCode: Record<string, string> = { xs: '01', s: '02', m: '03', l: '04' }
  return `${productCode}-${customCode(length, lengthCodes, lengthValues)}-${customCode(shape, shapeCodes, shapeValues)}-${sizeCode[size] || '02'}`
}

function toPayloadData(row: GridRow, media: Media[], supplierOptions: SupplierOption[]) {
  const parsedVariants = row.variants.trim() ? JSON.parse(row.variants) : []
  if (!Array.isArray(parsedVariants)) throw new Error('Variants must be a JSON array.')
  const variants = parsedVariants.map(({ salePrice, price, ...variant }) => {
    const old = row.originalPricing?.variants?.find((old) => (variant.id && old.id === variant.id) || (old.length === variant.length && old.shape === variant.shape && old.size === variant.size))
    const supplierRefs = Array.isArray(variant.suppliers) ? variant.suppliers : String(variant.suppliers || '').split(';').map((value) => value.trim()).filter(Boolean)
    const variantSuppliers = supplierRefs.map((value: any) => {
      const reference = mediaID(value)
      const match = supplierOptions.find((supplier) => String(supplier.id) === reference || supplier.name.toLowerCase() === reference.toLowerCase())
      if (!match) throw new Error(`Unknown variant supplier “${reference}”. Use its ID or exact name.`)
      return match.id
    })
    return { ...variant, suppliers: variantSuppliers, supplierSKU: variant.supplierSKU ?? old?.supplierSKU, purchaseURL: variant.purchaseURL ?? old?.purchaseURL, ...toStoredPriceFields({ price: price ?? (salePrice != null ? row.price : null), salePrice }, old, row.originalPricing), size: variant.size || 's', image: resolveMedia(mediaID(variant.image), media) }
  })

  const gallery = row.gallery.trim()
    ? row.gallery.split(';').map((value) => resolveMedia(value, media)).filter((value) => value !== null)
    : []
  const suppliers = row.suppliers.split(';').map((value) => value.trim()).filter(Boolean).map((value) => {
    const match = supplierOptions.find((supplier) => String(supplier.id) === value || supplier.name.toLowerCase() === value.toLowerCase())
    if (!match) throw new Error(`Unknown supplier “${value}”. Use its ID or exact name.`)
    return match.id
  })

  return {
    title: row.title,
    chineseName: row.chineseName || null,
    slug: row.slug,
    sku: row.sku || null,
    supplierSKU: row.supplierSKU || null,
    suppliers,
    purchaseURL: row.purchaseURL || null,
    description: row.description,
    ...toStoredPriceFields({ price: row.price, salePrice: row.salePrice }, row.originalPricing),
    category: row.category,
    length: row.length || null,
    shape: row.shape || null,
    featuredImage: resolveMedia(row.featuredImage, media),
    gallery,
    variants,
    brand: row.brand || null,
    material: row.material || 'ABS Plastic',
    color: row.color || null,
    gender: row.gender || 'unisex',
    ageGroup: row.ageGroup || 'adult',
    condition: row.condition || 'new',
    adult: parseBoolean(row.adult),
    multipack: row.multipack.trim() ? Number(row.multipack) : null,
    gtin: row.gtin || null,
    mpn: row.mpn || null,
    googleProductCategory: row.googleProductCategory || 'Health & Beauty > Personal Care > Cosmetics > Nail Care > False Nails',
    seoTitle: row.seoTitle || null,
    seoDescription: row.seoDescription || null,
    seoCanonicalUrl: row.seoCanonicalUrl || null,
    seoNoIndex: parseBoolean(row.seoNoIndex),
    shippingWeight: row.shippingWeight.trim() ? Number(row.shippingWeight) : 0.2,
    status: row.status,
    isNew: parseBoolean(row.isNew),
    isBestSeller: parseBoolean(row.isBestSeller),
  }
}

export function ProductMediaAudit() {
  const [imageIssues, setImageIssues] = useState<Array<{ id: string; title: string; slot: string; reason: string }> | null>(null)
  const [checking, setChecking] = useState(false)
  const [auditError, setAuditError] = useState('')
  const checkImages = async () => {
    setChecking(true)
    setAuditError('')
    try {
      const response = await fetch('/api/marketing/media-audit', { credentials: 'same-origin' })
      if (!response.ok) throw new Error('Could not check product images. Please try again.')
      const data = await response.json()
      setImageIssues(data.issues || [])
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'Could not check product images.')
    } finally {
      setChecking(false)
    }
  }
  return (
    <div style={{ marginBlock: '1rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className="ui-button ui-button--secondary" disabled={checking} onClick={checkImages}>{checking ? 'Checking images…' : 'Check product images'}</button>
        {auditError && <span role="alert" style={{ color: 'var(--brand-danger)' }}>{auditError}</span>}
        {imageIssues && imageIssues.length > 0 && <details style={{ alignSelf: 'center' }}>
          <summary style={{ cursor: 'pointer', color: 'var(--brand-danger)', fontWeight: 600 }}>Image issues ({imageIssues.length})</summary>
          <ul style={{ margin: '8px 0', paddingInlineStart: 20 }}>
            {imageIssues.map((issue, index) => <li key={`${issue.id}-${issue.slot}-${index}`}>
              <Link href={`/admin/collections/products/${encodeURIComponent(issue.id)}`}>{issue.title}</Link> — {issue.slot}: {issue.reason}
            </li>)}
          </ul>
        </details>}
        {imageIssues?.length === 0 && <span style={{ alignSelf: 'center', color: 'var(--brand-text-secondary)' }}>Images checked: no missing product images.</span>}
      </div>
    </div>
  )
}

export function ProductBulkEditor() {
  const [rows, setRows] = useState<GridRow[]>([])
  const [originalRows, setOriginalRows] = useState<GridRow[]>([])
  const [media, setMedia] = useState<Media[]>([])
  const [supplierOptions, setSupplierOptions] = useState<SupplierOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingID, setDeletingID] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalProducts, setTotalProducts] = useState(0)
  const [search, setSearch] = useState('')
  const [mediaSearch, setMediaSearch] = useState('')
  const [columnSearch, setColumnSearch] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [variantEditor, setVariantEditor] = useState<{ rowIndex: number; variants: ProductVariant[]; values: { combinations: Array<{ shape: string; length: string }>; size: string[] }; newPair: { shape: string; length: string } } | null>(null)
  const [selectedRange, setSelectedRange] = useState<{ startRow: number; startColumn: number; endRow: number; endColumn: number } | null>(null)
  const [isSelecting, setIsSelecting] = useState(false)
  const [variantDisplay, setVariantDisplay] = useState<'collapsed' | 'expanded'>('collapsed')
  const [expandedVariants, setExpandedVariants] = useState<Set<string>>(() => new Set())
  const [filters, setFilters] = useState({ status: '', category: '', shape: '', length: '', color: '', brand: '' })
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<ColumnKey[]>(() => columns.map(({ key }) => key))
  const [columnPreferencesLoaded, setColumnPreferencesLoaded] = useState(false)
  const [imagePickerRow, setImagePickerRow] = useState<number | null>(null)

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('quickcart-spreadsheet-columns') || 'null')
      if (Array.isArray(saved)) {
        const valid = new Set(saved.filter((key): key is ColumnKey => columns.some((column) => column.key === key)))
        if (window.localStorage.getItem('quickcart-spreadsheet-columns-version') !== COLUMN_PREFERENCE_VERSION) {
          NEWNESS_DIAGNOSTIC_COLUMNS.forEach((key) => valid.add(key))
          window.localStorage.setItem('quickcart-spreadsheet-columns-version', COLUMN_PREFERENCE_VERSION)
        }
        if (valid.size) setVisibleColumnKeys(columns.filter(({ key }) => valid.has(key)).map(({ key }) => key))
      } else {
        window.localStorage.setItem('quickcart-spreadsheet-columns-version', COLUMN_PREFERENCE_VERSION)
      }
    } catch { /* Keep all columns visible when saved preferences are unavailable. */ }
    setColumnPreferencesLoaded(true)
  }, [])

  useEffect(() => {
    if (!columnPreferencesLoaded) return
    try { window.localStorage.setItem('quickcart-spreadsheet-columns', JSON.stringify(visibleColumnKeys)) } catch { /* Column preferences are optional. */ }
  }, [columnPreferencesLoaded, visibleColumnKeys])

  const visibleColumns = useMemo(() => columns.filter(({ key }) => visibleColumnKeys.includes(key)), [visibleColumnKeys])
  const matchingColumns = useMemo(() => {
    const query = columnSearch.trim().toLocaleLowerCase()
    return columns.filter(({ key, label }) => !query || `${label} ${key}`.toLocaleLowerCase().includes(query))
  }, [columnSearch])

  useEffect(() => {
    const saved = window.localStorage.getItem('quickcart-variant-display')
    if (saved === 'expanded' || saved === 'collapsed') setVariantDisplay(saved)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const productOnly = new URLSearchParams(window.location.search).get('product')
      const productsResponse = await fetch(productOnly ? `/api/products/${encodeURIComponent(productOnly)}?depth=1` : `/api/products?limit=${pageSize}&page=${page}&depth=1&sort=title`, { credentials: 'same-origin' })
      if (!productsResponse.ok) throw new Error('Could not load products. Check that you are logged in to the admin.')
      const productsResult = await productsResponse.json()
      const productDocs = productOnly ? (productsResult?.id ? [productsResult] : []) : (productsResult.docs || [])
      const nextRows = (productDocs as Product[]).map(toGridRow)
      setRows(nextRows)
      setOriginalRows(nextRows)
      setTotalPages(productOnly ? 1 : productsResult.totalPages || 1)
      setTotalProducts(productOnly ? nextRows.length : productsResult.totalDocs || nextRows.length)
      setMessage(`Loaded page ${page} with ${nextRows.length} products.`)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load products.')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])

  useEffect(() => {
    let active = true
    const mediaParams = new URLSearchParams({ limit: '1000', depth: '0', sort: 'filename' })
    for (const field of ['filename', 'title', 'mimeType', 'url']) mediaParams.set(`select[${field}]`, 'true')
    Promise.all([
      fetch(`/api/media?${mediaParams}`, { credentials: 'same-origin' }),
      fetch('/api/studio/suppliers', { credentials: 'same-origin' }),
    ]).then(async ([mediaResponse, suppliersResponse]) => {
      if (!mediaResponse.ok || !suppliersResponse.ok) throw new Error('Could not load image and supplier options. Please reload this page.')
      const [mediaResult, supplierResult] = await Promise.all([mediaResponse.json(), suppliersResponse.json()])
      if (active) {
        setMedia(mediaResult.docs || [])
        setSupplierOptions(supplierResult.docs || [])
      }
    }).catch((error) => { if (active) setError(error.message || 'Could not load image and supplier options.') })
    return () => { active = false }
  }, [])

  useEffect(() => { void load() }, [load])

  const dirtyIDs = useMemo(() => {
    const originalByID = new Map(originalRows.map((row) => [row.id, row]))
    return new Set(rows.filter((row) => JSON.stringify(row) !== JSON.stringify(originalByID.get(row.id))).map((row) => row.id))
  }, [originalRows, rows])

  const pickerMedia = useMemo(() => {
    const currentIDs = new Set<string>()
    for (const row of rows) {
      if (row.featuredImage) currentIDs.add(row.featuredImage)
      row.gallery.split(';').map((value) => value.trim()).filter(Boolean).forEach((id) => currentIDs.add(id))
      try {
        const variants = JSON.parse(row.variants || '[]')
        if (Array.isArray(variants)) variants.forEach((variant) => {
          const id = mediaID(variant.image)
          if (id) currentIDs.add(id)
        })
      } catch { /* Keep malformed JSON editable; save reports the validation error. */ }
    }
    const query = mediaSearch.trim().toLowerCase()
    return media.filter((item) => (item.mimeType === 'image/webp' || currentIDs.has(String(item.id))) && (!query || String(item.filename || item.title || '').toLowerCase().includes(query)))
  }, [media, mediaSearch, rows])

  const visibleRows = useMemo(() => {
    return rows.filter((row) => matchesProductBulkFilters(row, search, filters))
  }, [rows, search, filters])

  const visibleVariantRows = visibleRows.filter((row) => {
    try { return JSON.parse(row.variants || '[]').length > 0 } catch { return false }
  })
  const allVisibleVariantsExpanded = visibleVariantRows.length > 0 && visibleVariantRows.every((row) => expandedVariants.has(row.id))

  const toggleVisibleVariants = () => {
    const nextDisplay = allVisibleVariantsExpanded ? 'collapsed' : 'expanded'
    setVariantDisplay(nextDisplay)
    window.localStorage.setItem('quickcart-variant-display', nextDisplay)
    const visibleIDs = new Set(visibleVariantRows.map((row) => row.id))
    setExpandedVariants((current) => {
      const next = new Set([...current].filter((id) => !visibleIDs.has(id)))
      if (nextDisplay === 'expanded') visibleIDs.forEach((id) => next.add(id))
      return next
    })
  }

  useEffect(() => {
    if (variantDisplay === 'expanded') setExpandedVariants(new Set(rows.filter((row) => { try { return JSON.parse(row.variants || '[]').length > 0 } catch { return false } }).map((row) => row.id)))
  }, [rows, variantDisplay])

  const duplicateProduct = async (rowIndex: number) => {
    const row = rows[rowIndex]
    if (!row) return
    try {
      const data = toPayloadData(row, media, supplierOptions)
      const variants = data.variants.map(({ id, sku, ...variant }) => variant)
      const response = await fetch('/api/products', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, title: `${row.title}-duplicate`, slug: '', sku: '', status: 'draft', variants }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.errors?.[0]?.message || result.message || `HTTP ${response.status}`)
      await load()
      setMessage(`Created ${row.title}-duplicate as a draft.`)
    } catch (duplicateError) {
      setError(duplicateError instanceof Error ? duplicateError.message : 'Could not duplicate product.')
    }
  }

  const deleteProduct = async (row: GridRow) => {
    if (!window.confirm(`Delete “${row.title}” and any images used only by this product?`)) return
    const requestDelete = (force: boolean) => fetch('/api/studio/products/bulk', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', items: [{ id: row.id }], force }),
    })
    setDeletingID(row.id)
    setError('')
    try {
      let response = await requestDelete(false)
      let result = await response.json().catch(() => ({}))
      if (response.status === 409 && result.requiresForce) {
        if (!window.confirm('This product is referenced by orders or Pinterest posts. Delete the product anyway? Historical records remain, and shared or referenced images will be kept.')) return
        response = await requestDelete(true)
        result = await response.json().catch(() => ({}))
      }
      if (!response.ok) throw new Error(result.error || 'Could not delete product.')
      if (result.failed?.length) throw new Error(result.failed[0].error || 'Could not delete product.')
      await load()
      setMessage(`Deleted ${row.title}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete product.')
    } finally {
      setDeletingID('')
    }
  }

  const updateCell = (rowIndex: number, columnIndex: number, value: string) => {
    const column = visibleColumns[columnIndex]
    if (!column || column.readOnly) return
    const { key } = column
    setRows((current) => current.map((row, index) => index === rowIndex ? { ...row, [key]: value } : row))
    setMessage('')
  }

  const uploadMedia = async (file: File, productID?: string) => {
    setMessage(`Uploading and converting ${file.name}…`)
    const body = new FormData()
    body.append('file', file)
    if (productID) body.append('product', productID)
    const response = await fetch('/api/media', { method: 'POST', credentials: 'same-origin', body })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(result.errors?.[0]?.message || result.message || 'Image upload failed')
    const uploaded = result.doc as Media
    setMedia((current) => [uploaded, ...current.filter((item) => String(item.id) !== String(uploaded.id))])
    setMessage(uploaded.mimeType === 'image/webp' ? `${uploaded.filename || file.name} is ready as WebP.` : `${uploaded.filename || file.name} uploaded in its original format.`)
    return uploaded
  }

  const openVariantEditor = (rowIndex: number) => {
    try {
      const parsed = rows[rowIndex].variants.trim() ? JSON.parse(rows[rowIndex].variants) : []
      if (!Array.isArray(parsed)) throw new Error('Variants must be a JSON array.')
      const variants = parsed.map((variant) => ({
        ...variant,
        sku: variant.sku || '',
        length: variant.length || 'short',
        shape: variant.shape || 'almond',
        size: variant.size || 's',
        suppliers: Array.isArray(variant.suppliers) ? variant.suppliers.map(mediaID).join('; ') : '',
        price: variant.price ?? null,
        salePrice: variant.salePrice ?? null,
        image: (() => { const imageID = mediaID(variant.image || rows[rowIndex].featuredImage); return media.find((item) => String(item.id) === imageID)?.filename || imageID })(),
        stock: Number(variant.stock ?? 10),
        trackStock: Boolean(variant.trackStock ?? true),
        enabled: variant.enabled !== false,
      }))
      const combinations = uniqueLengthShapePairs(variants)
      setVariantEditor({ rowIndex, variants, values: {
        combinations: combinations.length ? combinations : [{ length: 'short', shape: 'almond' }],
        size: [...new Set(variants.map((variant) => variant.size))].length ? [...new Set(variants.map((variant) => variant.size))].sort((a, b) => ['xs', 's', 'm', 'l'].indexOf(a) - ['xs', 's', 'm', 'l'].indexOf(b)) : ['xs', 's', 'm'],
      }, newPair: { length: 'short', shape: 'almond' } })
      setError('')
    } catch (variantError) {
      setError(`Cannot open variants for ${rows[rowIndex].title}: ${variantError instanceof Error ? variantError.message : 'Invalid JSON'}`)
    }
  }

  const applyVariantEditor = () => {
    if (!variantEditor) return
    updateCell(variantEditor.rowIndex, columns.findIndex((column) => column.key === 'variants'), JSON.stringify(variantEditor.variants, null, 2))
    setVariantEditor(null)
  }

  const syncVariantCombinations = () => {
    if (!variantEditor) return
    const existing = new Map(variantEditor.variants.map((variant) => [`${variant.shape}|${variant.length}|${variant.size}`, variant]))
    const next: ProductVariant[] = []
    for (const { shape, length } of variantEditor.values.combinations) for (const size of variantEditor.values.size) {
      const key = `${shape}|${length}|${size}`
      next.push(existing.get(key) || {
        sku: getVariantSKU(rows[variantEditor.rowIndex], shape, length, size, [...new Set(variantEditor.values.combinations.map((pair) => pair.shape))], [...new Set(variantEditor.values.combinations.map((pair) => pair.length))]),
        shape, length, size,
        price: null,
        salePrice: null,
        image: mediaID(rows[variantEditor.rowIndex]?.featuredImage) || null,
        stock: 10, trackStock: true, enabled: true,
      })
    }
    setVariantEditor({ ...variantEditor, variants: next })
  }

  const handleVariantPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    const startRow = Number(target.dataset.variantRow)
    const startColumn = Number(target.dataset.variantColumn)
    if (!variantEditor || !Number.isInteger(startRow) || !Number.isInteger(startColumn)) return
    const matrix = parseTSV(event.clipboardData.getData('text/plain'))
    event.preventDefault()
    const keys: Array<keyof ProductVariant> = ['sku', 'length', 'shape', 'size', 'price', 'salePrice', 'stock', 'image', 'trackStock', 'enabled', 'supplierSKU', 'suppliers', 'purchaseURL', 'gtin', 'mpn']
    setVariantEditor((current) => {
      if (!current) return current
      const variants = [...current.variants]
      matrix.forEach((values, rowOffset) => values.forEach((value, columnOffset) => {
        const rowIndex = startRow + rowOffset
        const key = keys[startColumn + columnOffset]
        if (!key) return
        while (variants.length <= rowIndex) variants.push({ sku: '', length: 'short', shape: 'almond', size: 's', stock: 0, trackStock: false, enabled: true })
        const variant = { ...variants[rowIndex] }
        if (key === 'price' || key === 'salePrice') variant[key] = value.trim() ? Number(value) : null
        else if (key === 'stock') variant.stock = Number(value || 0)
        else if (key === 'trackStock' || key === 'enabled') variant[key] = parseBoolean(value)
        else if (key === 'image') variant.image = resolveMedia(value, media)
        else variant[key] = value as never
        variants[rowIndex] = variant
      }))
      return { ...current, variants }
    })
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    const rowIndex = Number(target.dataset.row)
    const columnIndex = Number(target.dataset.column)
    if (!Number.isInteger(rowIndex) || !Number.isInteger(columnIndex)) return
    const matrix = parseTSV(event.clipboardData.getData('text/plain'))
    if (matrix.length === 1 && matrix[0].length === 1) return
    event.preventDefault()
    setRows((current) => current.map((row, currentRowIndex) => {
      const pastedRow = matrix[currentRowIndex - rowIndex]
      if (!pastedRow) return row
      let nextRow = row
      pastedRow.forEach((value, offset) => {
        const targetColumn = columnIndex + offset
        const column = visibleColumns[targetColumn]
        if (column && !column.readOnly) nextRow = { ...nextRow, [column.key]: value }
      })
      return nextRow
    }))
    setMessage(`Pasted into ${Math.min(matrix.length, rows.length - rowIndex)} product row(s). Save changes to apply them.`)
  }

  const handleCopy = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLTextAreaElement
    if (target instanceof HTMLTextAreaElement && target.selectionStart !== target.selectionEnd) return
    if (!selectedRange) return
    const top = Math.min(selectedRange.startRow, selectedRange.endRow)
    const bottom = Math.max(selectedRange.startRow, selectedRange.endRow)
    const left = Math.min(selectedRange.startColumn, selectedRange.endColumn)
    const right = Math.max(selectedRange.startColumn, selectedRange.endColumn)
    const quote = (value: string) => /[\t\r\n"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
    const tsv = rows.slice(top, bottom + 1).map((row) => visibleColumns.slice(left, right + 1).map(({ key }) => quote(row[key])).join('\t')).join('\n')
    event.preventDefault()
    event.clipboardData.setData('text/plain', tsv)
  }

  const save = async () => {
    if (dirtyIDs.size === 0) return
    setSaving(true)
    setError('')
    const failures: string[] = []
    let saved = 0
    for (const row of rows) {
      if (!dirtyIDs.has(row.id)) continue
      try {
        const data = toPayloadData(row, media, supplierOptions)
        if (!data.title.trim() || !data.slug.trim() || data.price === null || !Number.isFinite(data.price) || data.price < 0) {
          throw new Error('Title, slug, and a valid non-negative price are required.')
        }
        const response = await fetch(`/api/products/${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
        if (!response.ok) {
          const result = await response.json().catch(() => ({}))
          throw new Error(result.errors?.[0]?.message || result.message || `HTTP ${response.status}`)
        }
        saved += 1
      } catch (saveError) {
        failures.push(`${row.title || row.id}: ${saveError instanceof Error ? saveError.message : 'Save failed'}`)
      }
    }
    await load()
    setSaving(false)
    if (failures.length) setError(`${saved} saved. ${failures.length} row(s) need attention: ${failures.join(' | ')}`)
    else setMessage(`Saved ${saved} product(s).`)
  }

  const exportTSV = () => {
    const blob = new Blob([serializeTSV(rows)], { type: 'text/tab-separated-values;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'products-bulk-edit.tsv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const toolbarStyle: React.CSSProperties = { display: 'grid', gap: '0.65rem', marginBlock: '1rem' }
  const inputStyle: React.CSSProperties = {
    width: '100%',
    minWidth: 90,
    minHeight: 34,
    padding: '0.4rem 0.55rem',
    border: '1px solid var(--brand-border)',
    borderRadius: 'var(--brand-radius-sm)',
    background: 'var(--brand-surface)',
    color: 'var(--brand-text-primary)',
    fontSize: 'var(--brand-font-size-caption)',
  }

  return (
    <main className="product-studio mx-auto min-h-screen max-w-[1600px] bg-[#f7f3f0] px-5 py-10 font-sans text-base antialiased text-[#302522] md:px-8 lg:px-10">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Spreadsheet</h1>
        <p className="mt-2 max-w-[1000px] text-sm text-[#766966]">
        Edit cells directly or paste a tab-separated range copied from Excel or Google Sheets. One row represents one product. Use “Edit variants” for a readable variant table; image cells accept a Media ID or filename. Created date, Published date, and Storefront New status are read-only diagnostic columns.
        </p>
      </header>
      <ProductWorkspaceTabs />
      <div className="product-bulk-controls-panel" style={toolbarStyle}>
        <div className="product-bulk-toolbar-row">
          <div className="product-bulk-toolbar-group">
            <button type="button" onClick={exportTSV} className="ui-button ui-button--secondary" disabled={loading || rows.length === 0}>Export TSV</button>
            <button type="button" onClick={() => void load()} className="ui-button ui-button--secondary" disabled={loading || saving || dirtyIDs.size > 0}>Reload</button>
          </div>
          <div className="product-bulk-toolbar-group product-bulk-search-group">
            <input className="product-bulk-product-search" aria-label="Search products on this page" placeholder="Filter products by title or SKU" value={search} onChange={(event) => setSearch(event.target.value)} style={{ ...inputStyle, width: 240 }} />
          </div>
        </div>
        <div className="product-bulk-toolbar-row product-bulk-filters">
        {(['status', 'category', 'shape', 'length', 'color', 'brand'] as const).map((key) => {
          const options = [...new Set(rows.flatMap((row) => key === 'shape' || key === 'length' ? row[key].split(',').map((value) => value.trim()).filter(Boolean) : row[key] ? [row[key]] : []))].sort()
          const label = key === 'category' ? 'categories' : key === 'status' ? 'statuses' : `${key}s`
          const filterWidth = { status: 168, category: 190, shape: 148, length: 148, color: 156, brand: 156 }[key]
          return <select key={key} className={`product-bulk-filter-select product-bulk-filter-select--${key}`} aria-label={`Filter by ${key}`} value={filters[key]} onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))} style={{ ...inputStyle, width: filterWidth }}><option value="">All {label}</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
        })}
        <button type="button" onClick={toggleVisibleVariants} className="ui-button ui-button--secondary" disabled={visibleVariantRows.length === 0}>
          {allVisibleVariantsExpanded ? 'Collapse all variants' : 'Expand all variants'}
        </button>
        <details className="product-bulk-column-picker">
          <summary className="ui-button ui-button--secondary" aria-label="Choose visible spreadsheet columns">Columns <span>{visibleColumns.length}/{columns.length}</span></summary>
          <div className="product-bulk-column-picker-menu" aria-label="Spreadsheet columns">
            <div className="product-bulk-column-picker-heading">Visible columns</div>
            <input
              type="search"
              aria-label="Search spreadsheet columns"
              className="admin-searchable-select-search product-bulk-column-search"
              placeholder="Search by column name…"
              value={columnSearch}
              onChange={(event) => setColumnSearch(event.target.value)}
            />
            {matchingColumns.length ? matchingColumns.map(({ key, label }) => {
              const checked = visibleColumnKeys.includes(key)
              return <label key={key} className="product-bulk-column-option">
                <input type="checkbox" checked={checked} disabled={checked && visibleColumnKeys.length === 1} onChange={() => {
                  setSelectedRange(null)
                  setVisibleColumnKeys((current) => checked ? current.filter((item) => item !== key) : columns.filter((column) => current.includes(column.key) || column.key === key).map((column) => column.key))
                }} />
                <span>{label}</span>
              </label>
            }) : <p className="product-bulk-column-empty" role="status">No columns match “{columnSearch}”.</p>}
            <button type="button" className="product-bulk-column-reset" onClick={() => { setSelectedRange(null); setColumnSearch(''); setVisibleColumnKeys(columns.map(({ key }) => key)) }}>Show all columns</button>
          </div>
        </details>
        </div>
        <div className="product-bulk-toolbar-row product-bulk-pagination">
          <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} className="ui-button ui-button--secondary" disabled={loading || saving || dirtyIDs.size > 0 || page <= 1}>Previous</button>
          <span>Page {page} of {totalPages} · {totalProducts} products total</span>
          <label className="admin-page-size-control">Per page
            <select className="admin-page-size-select" aria-label="Spreadsheet products per page" value={pageSize} disabled={loading || saving || dirtyIDs.size > 0 || Boolean(new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('product'))} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}</select>
          </label>
          <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} className="ui-button ui-button--secondary" disabled={loading || saving || dirtyIDs.size > 0 || page >= totalPages}>Next</button>
          {loading ? <span>Loading products…</span> : <span>{rows.length} on this page · {dirtyIDs.size} changed</span>}
          <button type="button" onClick={() => void save()} className="ui-button ui-button--primary product-bulk-save-button" disabled={loading || saving || dirtyIDs.size === 0}>
            {saving ? 'Saving…' : `Save changes${dirtyIDs.size ? ` (${dirtyIDs.size})` : ''}`}
          </button>
        </div>
      </div>
      {message && <p role="status" style={{ color: 'var(--brand-text-secondary)' }}>{message}</p>}
      {error && <p role="alert" style={{ color: 'var(--brand-danger)' }}>{error}</p>}
      {loading ? <p>Loading…</p> : rows.length === 0 ? <p>No products found.</p> : (
        <div className="product-bulk-table-scroll" onPasteCapture={handlePaste} onCopy={handleCopy} onMouseUp={() => setIsSelecting(false)} style={{ overflow: 'auto', maxHeight: '70vh', border: '1px solid var(--theme-elevation-300)' }}>
          <table className="product-bulk-table" style={{ borderCollapse: 'separate', borderSpacing: 0, minWidth: '100%', width: 'max-content', fontSize: 'var(--brand-font-size-caption)' }}>
            <thead style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--theme-elevation-100)' }}>
              <tr>
                <th className="product-bulk-sticky-image" style={{ padding: '0.65rem', position: 'sticky', left: 0, width: 84, minWidth: 84, background: 'var(--theme-elevation-100)', zIndex: 3 }}>Image</th>
                <th className="product-bulk-sticky-index" style={{ padding: '0.65rem', position: 'sticky', left: 84, width: 56, minWidth: 56, background: 'var(--theme-elevation-100)', zIndex: 3 }}>#</th>
                {visibleColumns.map((column) => <th key={column.key} style={{ minWidth: column.width, padding: '0.65rem', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid var(--theme-elevation-300)' }}>{column.label}</th>)}
                <th className="product-bulk-sticky-action" style={{ position: 'sticky', right: 0, zIndex: 3, minWidth: 168, padding: '0.65rem', textAlign: 'left', whiteSpace: 'nowrap', background: 'var(--theme-elevation-100)' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const rowIndex = rows.indexOf(row)
                const dirty = dirtyIDs.has(row.id)
                return (
                  <React.Fragment key={row.id}><tr style={{ background: dirty ? 'var(--theme-elevation-50, rgba(40,120,80,.08))' : undefined }}>
                    <td className="product-bulk-sticky-image" style={{ position: 'sticky', left: 0, zIndex: 1, width: 84, padding: 8, borderBottom: '1px solid var(--theme-elevation-150)', background: 'var(--theme-bg)' }}>
                      <img src={getFeaturedImageURL(row, media) || '/nail-placeholder.svg'} onError={(event) => { event.currentTarget.src = '/nail-placeholder.svg' }} alt={row.title} style={{ display: 'block', width: 64, height: 64, objectFit: 'cover', borderRadius: 'var(--brand-radius-sm)' }} />
                    </td>
                    <th className="product-bulk-sticky-index" style={{ position: 'sticky', left: 84, zIndex: 1, width: 56, minWidth: 56, padding: '0.5rem', borderBottom: '1px solid var(--theme-elevation-150)', background: 'var(--theme-bg)' }} title={`Product ID ${row.id}`}>
                      {dirty && <span aria-label="Unsaved changes" title="Unsaved changes" style={{ color: 'var(--brand-accent)' }}>● </span>}{rowIndex + 1}
                    </th>
                    {visibleColumns.map((column, columnIndex) => (
                      <td key={column.key}
                        onMouseDown={(event) => { if ((event.target as HTMLElement).closest('button, input[type=file]')) return; setSelectedRange((current) => event.shiftKey && current ? { ...current, endRow: rowIndex, endColumn: columnIndex } : { startRow: rowIndex, startColumn: columnIndex, endRow: rowIndex, endColumn: columnIndex }); setIsSelecting(true) }}
                        onMouseEnter={() => { if (isSelecting) setSelectedRange((current) => current ? { ...current, endRow: rowIndex, endColumn: columnIndex } : current) }}
                        style={{ minWidth: column.width, padding: '0.3rem', borderBottom: '1px solid var(--theme-elevation-150)', verticalAlign: 'top', color: 'var(--brand-text-primary)', background: selectedRange && rowIndex >= Math.min(selectedRange.startRow, selectedRange.endRow) && rowIndex <= Math.max(selectedRange.startRow, selectedRange.endRow) && columnIndex >= Math.min(selectedRange.startColumn, selectedRange.endColumn) && columnIndex <= Math.max(selectedRange.startColumn, selectedRange.endColumn) ? 'var(--brand-soft-strong)' : undefined }}>
                        {column.readOnly ? (
                          <span className={`product-bulk-readonly-cell${column.key === 'newBadgeStatus' ? ' product-bulk-readonly-cell--status' : ''}`} data-row={rowIndex} data-column={columnIndex}>{row[column.key]}</span>
                        ) : column.key === 'gallery' ? (
                          <>
                            <select data-row={rowIndex} data-column={columnIndex} multiple aria-label={`Gallery images for ${row.title}`} value={row.gallery.split(';').map((value) => value.trim()).filter(Boolean).map((value) => media.find((item) => String(item.id) === value || item.filename === value)?.id.toString() || value)} onChange={(event) => updateCell(rowIndex, columnIndex, [...event.currentTarget.selectedOptions].map((option) => option.value).join('; '))} style={{ ...inputStyle, minHeight: 96, color: 'var(--brand-text-primary)' }}>
                              {pickerMedia.map((item) => <option key={item.id} value={String(item.id)}>{item.filename || `Media ${item.id}`}</option>)}
                            </select>
                            <p style={{ margin: '3px 0', fontSize: 'var(--brand-font-size-caption)', color: 'var(--brand-text-secondary)' }}>Ctrl/Cmd-click to select multiple</p>
                            <input type="file" accept="image/*" multiple aria-label={`Upload gallery images for ${row.title}`} onChange={async (event) => { const input = event.currentTarget; const files = [...(input.files || [])]; if (!files.length) return; try { const uploaded = await Promise.all(files.map((file) => uploadMedia(file, row.id))); const current = rows[rowIndex].gallery.split(';').map((value) => value.trim()).filter(Boolean); updateCell(rowIndex, columnIndex, [...new Set([...current, ...uploaded.map((item) => String(item.id))])].join('; ')) } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed') } input.value = '' }} style={{ display: 'block', width: column.width, fontSize: 'var(--brand-font-size-caption)' }} />
                          </>
                        ) : column.key === 'variants' ? (
          <div>
                            <button type="button" onClick={() => openVariantEditor(rowIndex)} className="ui-button ui-button--secondary" style={{ whiteSpace: 'nowrap' }}>
                              Edit variants ({(() => { try { const v = JSON.parse(row.variants || '[]'); return Array.isArray(v) ? v.length : '?' } catch { return '!' } })()})
                            </button>
                            <div style={{ marginTop: 5, color: 'var(--brand-text-secondary)', fontSize: 'var(--brand-font-size-caption)' }}>Structured editor</div>
                          </div>
                        ) : column.multiline ? (
                          column.key === 'description' ? <>
                          <textarea
                            aria-label={`${column.label}, row ${rowIndex + 1}`}
                            data-row={rowIndex}
                            data-column={columnIndex}
                            rows={3}
                            value={row[column.key]}
                            onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                            style={{ ...inputStyle, minWidth: column.width, resize: 'vertical' }}
                          />
                          <label style={{ display: 'block', marginTop: 5, fontSize: 'var(--brand-font-size-caption)' }}>Insert uploaded image into Markdown
                              <input type="file" accept="image/*" onChange={async (event) => { const input = event.currentTarget; const file = input.files?.[0]; if (!file) return; try { const uploaded = await uploadMedia(file, row.id); if (!uploaded.url) throw new Error('Uploaded image URL is missing'); updateCell(rowIndex, columnIndex, `${row.description}${row.description ? '\n\n' : ''}![${uploaded.filename || 'Product image'}](${uploaded.url})`) } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed') } input.value = '' }} style={{ display: 'block', maxWidth: column.width, fontSize: 'var(--brand-font-size-caption)' }} />
                          </label>
                          </> : <textarea
                            aria-label={`${column.label}, row ${rowIndex + 1}`}
                            data-row={rowIndex}
                            data-column={columnIndex}
                            rows={3}
                            value={row[column.key]}
                            onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                            style={{ ...inputStyle, minWidth: column.width, resize: 'vertical' }}
                          />
                        ) : (
                          <>
                            <input
                              aria-label={`${column.label}, row ${rowIndex + 1}`}
                              data-row={rowIndex}
                              data-column={columnIndex}
                              list={column.key === 'featuredImage' ? 'product-media-options' : column.key === 'googleProductCategory' ? 'google-category-options' : undefined}
                              value={row[column.key]}
                              onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                              style={inputStyle}
                            />
                            {column.key === 'featuredImage' && <button type="button" className="ui-button ui-button--secondary product-bulk-choose-image" onClick={() => { setMediaSearch(''); setImagePickerRow(rowIndex) }}>Choose image</button>}
                            {column.key === 'purchaseURL' && /^https?:\/\//i.test(row.purchaseURL.trim()) && <a href={row.purchaseURL.trim()} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginTop: 4, fontSize: 'var(--brand-font-size-caption)' }}>Open product URL ↗</a>}
                            {column.key === 'featuredImage' && (() => {
                              const imageURL = getFeaturedImageURL(row, media)
                              return <>
                                <img src={imageURL || '/nail-placeholder.svg'} onError={(event) => { event.currentTarget.src = '/nail-placeholder.svg' }} alt={row.title || 'Selected product image'} style={{ display: 'block', marginTop: 6, maxWidth: 110, maxHeight: 80, objectFit: 'contain' }} />
                                <label style={{ display: 'block', marginTop: 5, fontSize: 'var(--brand-font-size-caption)' }}>Upload
                                  <input type="file" accept="image/*" aria-label={`Upload image for ${row.title}`} onChange={async (event) => { const input = event.currentTarget; const file = input.files?.[0]; if (!file) return; try { const uploaded = await uploadMedia(file, row.id); updateCell(rowIndex, columnIndex, String(uploaded.id)) } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed') } input.value = '' }} style={{ display: 'block', maxWidth: column.width, fontSize: 'var(--brand-font-size-caption)' }} />
                                </label>
                              </>
                            })()}
                          </>
                        )}
                      </td>
                    ))}
                    <td className="product-bulk-sticky-action" style={{ position: 'sticky', right: 0, zIndex: 1, minWidth: 168, padding: 6, borderBottom: '1px solid var(--theme-elevation-150)', background: 'var(--theme-bg)' }}>
                      <div className="product-bulk-row-actions">
                        <Link href={`/admin/collections/products/${encodeURIComponent(row.id)}`} className="product-bulk-row-action">Edit</Link>
                        <button type="button" onClick={() => void duplicateProduct(rowIndex)} className="product-bulk-row-action">Duplicate</button>
                        <button type="button" onClick={() => void deleteProduct(row)} disabled={deletingID === row.id || loading || saving} className="product-bulk-row-action product-bulk-row-action--danger">{deletingID === row.id ? 'Deleting…' : 'Delete'}</button>
                      </div>
                    </td>
                  </tr>
                  {expandedVariants.has(row.id) && (() => {
                    let variants: ProductVariant[] = []
                    try { variants = JSON.parse(row.variants || '[]') } catch { /* invalid JSON is handled by the variant editor */ }
                    return <tr key={`${row.id}-variants`} style={{ color: 'var(--brand-text-primary)', background: 'var(--brand-soft)' }}><td colSpan={visibleColumns.length + 3} style={{ padding: 12, color: 'var(--brand-text-primary)', background: 'var(--brand-soft)', borderBottom: '1px solid var(--brand-border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><strong>{row.title} · {variants.length} variants</strong><button type="button" onClick={() => openVariantEditor(rowIndex)} className="ui-button ui-button--secondary">Edit / copy / paste variants</button></div>
                      <div style={{ overflowX: 'auto', marginTop: 8 }}><table style={{ borderCollapse: 'collapse', width: '100%', textAlign: 'left', color: 'var(--brand-text-primary)', background: 'var(--brand-surface)' }}><thead><tr>{['SKU', 'Length', 'Shape', 'Size', 'Price', 'Stock', 'Image'].map((label) => <th key={label} style={{ padding: 6, color: 'var(--brand-text-primary)', background: 'var(--brand-soft)', borderBottom: '1px solid var(--brand-border)' }}>{label}</th>)}</tr></thead><tbody>{variants.map((variant, index) => { const image = media.find((item) => String(item.id) === mediaID(variant.image) || item.filename === variant.image); return <tr key={variant.id || index} style={{ color: 'var(--brand-text-primary)', background: 'var(--brand-surface)' }}>{[variant.sku, variant.length, variant.shape, variant.size?.toUpperCase(), variant.price ?? row.price, variant.stock, image?.filename || 'Product image'].map((value, cell) => <td key={cell} style={{ padding: 6, color: 'var(--brand-text-primary)', background: 'var(--brand-surface)', borderBottom: '1px solid var(--brand-border)' }}>{String(value ?? '')}</td>)}</tr> })}</tbody></table></div>
                    </td></tr>
                  })()}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
          <datalist id="product-media-options">
            {pickerMedia.map((item) => item.filename ? <option key={item.id} value={item.filename}>{item.filename} (ID {item.id})</option> : null)}
          </datalist>
          <datalist id="google-category-options">
            {['Health & Beauty > Personal Care > Cosmetics > Nail Care > False Nails', 'Health & Beauty > Personal Care > Cosmetics > Nail Care', 'Health & Beauty > Personal Care > Cosmetics > Nail Care > Nail Polish', 'Health & Beauty > Personal Care > Cosmetics'].map((category) => <option key={category} value={category} />)}
          </datalist>
        </div>
      )}
      {imagePickerRow !== null && rows[imagePickerRow] && <div className="product-bulk-image-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setImagePickerRow(null) }}>
        <section className="product-bulk-image-picker" role="dialog" aria-modal="true" aria-labelledby="product-bulk-image-picker-title" onKeyDown={(event) => { if (event.key === 'Escape') setImagePickerRow(null) }}>
          <div className="product-bulk-image-picker-header">
            <div><h2 id="product-bulk-image-picker-title">Choose featured image</h2><p>{rows[imagePickerRow].title}</p></div>
            <button type="button" className="ui-button ui-button--secondary" onClick={() => setImagePickerRow(null)}>Close</button>
          </div>
          <input autoFocus type="search" aria-label="Search images by name" placeholder="Search images by name" value={mediaSearch} onChange={(event) => setMediaSearch(event.target.value)} style={inputStyle} />
          <div className="product-bulk-image-picker-grid">
            {pickerMedia.map((item) => <button type="button" key={item.id} className="product-bulk-image-option" onClick={() => {
              const columnIndex = visibleColumns.findIndex(({ key }) => key === 'featuredImage')
              if (columnIndex >= 0) updateCell(imagePickerRow, columnIndex, String(item.id))
              setImagePickerRow(null)
            }}>
              <img src={item.url || '/nail-placeholder.svg'} alt="" />
              <span>{item.filename || item.title || `Media ${item.id}`}</span>
            </button>)}
            {pickerMedia.length === 0 && <p className="product-bulk-image-picker-empty">No images match this name.</p>}
          </div>
        </section>
      </div>}
      {variantEditor && (
        <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setVariantEditor(null) }} style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'grid', placeItems: 'center', padding: 20, background: 'rgba(15, 23, 42, 0.58)' }}>
          <section role="dialog" aria-modal="true" aria-labelledby="variant-editor-title" style={{ width: 'min(1200px, 96vw)', maxHeight: '90vh', overflow: 'auto', background: 'var(--brand-surface)', color: 'var(--brand-text-primary)', borderRadius: 'var(--brand-radius-sm)', padding: 24, boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
            <h2 id="variant-editor-title" style={{ marginTop: 0 }}>Variants — {rows[variantEditor.rowIndex]?.title}</h2>
            <p style={{ color: 'var(--brand-text-secondary)' }}>Select the exact Length + Shape pairs and sizes. Sync keeps existing SKU, price, stock, and image values for matching variants. You can paste tab-separated data into the table below.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBlock: 16 }}>
              <fieldset style={{ border: '1px solid var(--brand-border)', borderRadius: 'var(--brand-radius-sm)', padding: 12 }}>
                <legend style={{ paddingInline: 5, fontWeight: 600 }}>Length + Shape combinations</legend>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, marginBottom: 12 }}>
                  <select aria-label="Length" value={variantEditor.newPair.length} onChange={(event) => setVariantEditor({ ...variantEditor, newPair: { ...variantEditor.newPair, length: event.target.value } })}>{['x-short', 'short', 'medium', 'long', 'x-long', ...variantEditor.values.combinations.map((pair) => pair.length)].filter((value, index, all) => all.indexOf(value) === index).map((value) => <option key={value}>{value}</option>)}</select>
                  <select aria-label="Shape" value={variantEditor.newPair.shape} onChange={(event) => setVariantEditor({ ...variantEditor, newPair: { ...variantEditor.newPair, shape: event.target.value } })}>{['square', 'coffin', 'oval', 'almond', 'round', ...variantEditor.values.combinations.map((pair) => pair.shape)].filter((value, index, all) => all.indexOf(value) === index).map((value) => <option key={value}>{value}</option>)}</select>
                  <button type="button" onClick={() => setVariantEditor({ ...variantEditor, values: { ...variantEditor.values, combinations: [...new Map([...variantEditor.values.combinations, variantEditor.newPair].map((pair) => [`${pair.length}|${pair.shape}`, pair])).values()] } })} className="ui-button ui-button--secondary">Add</button>
                </div>
                {variantEditor.values.combinations.map((pair) => <label key={`${pair.length}|${pair.shape}`} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBlock: 6, textTransform: 'capitalize' }}><input type="checkbox" checked onChange={() => setVariantEditor({ ...variantEditor, values: { ...variantEditor.values, combinations: variantEditor.values.combinations.filter((item) => item !== pair) } })} />{pair.length.replace('-', ' ')} {pair.shape}</label>)}
              </fieldset>
              <fieldset style={{ border: '1px solid var(--brand-border)', borderRadius: 'var(--brand-radius-sm)', padding: 12 }}>
                <legend style={{ paddingInline: 5, fontWeight: 600 }}>Sizes</legend>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{['xs', 's', 'm', 'l', ...variantEditor.values.size].filter((value, index, all) => all.indexOf(value) === index).map((option) => <label key={option}><input type="checkbox" checked={variantEditor.values.size.includes(option)} onChange={(event) => setVariantEditor({ ...variantEditor, values: { ...variantEditor.values, size: event.target.checked ? [...variantEditor.values.size, option] : variantEditor.values.size.filter((value) => value !== option) } })} /> {option.toUpperCase()}</label>)}</div>
              </fieldset>
            </div>
            <button type="button" onClick={syncVariantCombinations} className="ui-button ui-button--secondary" style={{ marginBottom: 12 }}>Sync combinations &amp; generate SKUs</button>
            <div style={{ overflowX: 'auto' }}>
              <div onPaste={handleVariantPaste}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 1900 }}>
                <thead><tr>{['SKU', 'Length', 'Shape', 'Size', 'Price', 'Sale price', 'Stock', 'Variant image', 'Track stock', 'Enabled', 'Legacy Supplier SKU', 'Suppliers (IDs or names; separated by ;)', 'Product Purchase URL', 'GTIN', 'MPN', ''].map((label) => <th key={label} style={{ textAlign: 'left', padding: 8, borderBottom: '2px solid var(--brand-border)', whiteSpace: 'nowrap' }}>{label}</th>)}</tr></thead>
                <tbody>{variantEditor.variants.map((variant, index) => {
                  const edit = (key: keyof ProductVariant, value: string | number | boolean | null) => setVariantEditor((current) => current ? { ...current, variants: current.variants.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item) } : current)
                  const cellInput: React.CSSProperties = { ...inputStyle, minWidth: 90 }
                  const variantMedia = media.find((item) => String(item.id) === String(typeof variant.image === 'object' ? variant.image?.id || '' : variant.image || '') || item.filename === variant.image)
                  return <tr key={variant.id || index}>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={0} aria-label={`Variant ${index + 1} SKU`} value={variant.sku} onChange={(event) => edit('sku', event.target.value)} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={1} aria-label={`Variant ${index + 1} length`} placeholder="Length" value={variant.length} onChange={(event) => edit('length', event.target.value)} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={2} aria-label={`Variant ${index + 1} shape`} placeholder="Shape" value={variant.shape} onChange={(event) => edit('shape', event.target.value)} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><select data-variant-row={index} data-variant-column={3} aria-label={`Variant ${index + 1} size`} value={variant.size} onChange={(event) => edit('size', event.target.value)} style={cellInput}>{['xs','s','m','l'].map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={4} aria-label={`Variant ${index + 1} price`} type="number" min="0" value={variant.price ?? ''} onWheel={(event) => event.currentTarget.blur()} onChange={(event) => edit('price', event.target.value === '' ? null : Number(event.target.value))} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={5} aria-label={`Variant ${index + 1} sale price`} type="number" min="0" value={variant.salePrice ?? ''} onWheel={(event) => event.currentTarget.blur()} onChange={(event) => edit('salePrice', event.target.value === '' ? null : Number(event.target.value))} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={6} aria-label={`Variant ${index + 1} stock`} type="number" min="0" value={variant.stock} onChange={(event) => edit('stock', Number(event.target.value))} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={7} aria-label={`Variant ${index + 1} image filename or media ID`} list="product-media-options" placeholder="Product image" value={typeof variant.image === 'object' ? String(variant.image?.id || '') : String(variant.image || '')} onChange={(event) => edit('image', event.target.value)} style={{ ...cellInput, minWidth: 190 }} /><img src={variantMedia?.url || '/nail-placeholder.svg'} onError={(event) => { event.currentTarget.src = '/nail-placeholder.svg' }} alt={variantMedia?.filename || `Variant ${index + 1} image`} style={{ display: 'block', marginTop: 4, maxWidth: 52, maxHeight: 52, objectFit: 'cover' }} /><label style={{ display: 'block', fontSize: 'var(--brand-font-size-caption)', marginTop: 4 }}>Upload<input type="file" accept="image/*" aria-label={`Upload image for variant ${index + 1}`} onChange={async (event) => { const input = event.currentTarget; const file = input.files?.[0]; if (!file) return; try { const uploaded = await uploadMedia(file, rows[variantEditor.rowIndex]?.id); edit('image', uploaded.id) } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed') } input.value = '' }} style={{ display: 'block', maxWidth: 180, fontSize: 'var(--brand-font-size-caption)' }} /></label></td>
                    <td style={{ padding: 5, textAlign: 'center' }}><input data-variant-row={index} data-variant-column={8} aria-label={`Variant ${index + 1} track stock`} type="checkbox" checked={variant.trackStock} onChange={(event) => edit('trackStock', event.target.checked)} /></td>
                    <td style={{ padding: 5, textAlign: 'center' }}><input data-variant-row={index} data-variant-column={9} aria-label={`Variant ${index + 1} enabled`} type="checkbox" checked={variant.enabled} onChange={(event) => edit('enabled', event.target.checked)} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={10} aria-label={`Variant ${index + 1} legacy supplier SKU`} value={variant.supplierSKU || ''} onChange={(event) => edit('supplierSKU', event.target.value)} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={11} aria-label={`Variant ${index + 1} suppliers`} placeholder="ID or exact name; separate with ;" value={Array.isArray(variant.suppliers) ? variant.suppliers.map(mediaID).join('; ') : variant.suppliers || ''} onChange={(event) => edit('suppliers', event.target.value)} style={{ ...cellInput, minWidth: 230 }} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={12} aria-label={`Variant ${index + 1} product purchase URL`} value={variant.purchaseURL || ''} onChange={(event) => edit('purchaseURL', event.target.value)} style={{ ...cellInput, minWidth: 220 }} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={13} aria-label={`Variant ${index + 1} GTIN`} value={variant.gtin || ''} onChange={(event) => edit('gtin', event.target.value)} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><input data-variant-row={index} data-variant-column={14} aria-label={`Variant ${index + 1} MPN`} value={variant.mpn || ''} onChange={(event) => edit('mpn', event.target.value)} style={cellInput} /></td>
                    <td style={{ padding: 5 }}><button type="button" onClick={() => setVariantEditor((current) => current ? { ...current, variants: current.variants.filter((_, itemIndex) => itemIndex !== index) } : current)} className="ui-button ui-button--danger">Remove</button></td>
                  </tr>
                })}</tbody>
              </table>
              </div>
            </div>
            <div style={{ ...toolbarStyle, justifyContent: 'space-between' }}>
              <button type="button" onClick={() => setVariantEditor((current) => current ? { ...current, variants: [...current.variants, { sku: '', length: 'short', shape: 'almond', size: 's', price: Number(rows[current.rowIndex]?.price || 0), salePrice: rows[current.rowIndex]?.salePrice ? Number(rows[current.rowIndex].salePrice) : null, image: mediaID(rows[current.rowIndex]?.featuredImage) || null, stock: 10, trackStock: true, enabled: true }] } : current)} className="ui-button ui-button--secondary">+ Add variant</button>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={() => setVariantEditor(null)} className="ui-button ui-button--secondary">Cancel</button>
                <button type="button" onClick={applyVariantEditor} className="ui-button ui-button--primary">Apply variants</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
