type ProductLike = {
  length?: string
  shape?: string
  variants?: { enabled?: boolean; length?: string; shape?: string }[] | null
}

// 按在售商品统计实际使用的长度/甲型；与导航接口使用的口径保持一致。
export function usedDimensionValues(products: ProductLike[], key: 'length' | 'shape'): Set<string> {
  const values = new Set<string>()
  for (const product of products) {
    const all = Array.isArray(product.variants) ? product.variants : []
    const active = all.filter((variant) => variant.enabled !== false)
    const productValues = all.length ? active.map((variant) => variant[key]) : String(product[key] || '').split(',')
    for (const raw of productValues) {
      const value = String(raw || '').trim()
      if (value) values.add(value)
    }
  }
  return values
}

// 只保留有在售商品的分类，避免导航出现点进去是空列表的选项。
export function filterOptionsWithProducts<T extends { value: unknown }>(options: T[], usedValues: Set<string>): T[] {
  return options.filter((option) => usedValues.has(String(option.value)))
}
