type Variant = Record<string, any>
const keyOf = (variant: Variant) => `${variant.length}|${variant.shape}|${variant.size}`

/**
 * 保存商品时合并规格：
 * - 选中的组合恢复/更新；
 * - 取消的组合默认停用，保留原 id、SKU、库存和历史；
 * - 调用方确认“无库存且无订单引用”的规格放进 removable，才真正删除，避免留下只能在一处看到的幽灵规格。
 */
export function mergeProductVariants(
  existing: Variant[],
  selected: Variant[],
  removable: ReadonlySet<string> = new Set(),
) {
  const byKey = new Map(existing.map((variant) => [keyOf(variant), variant]))
  const selectedKeys = new Set(selected.map(keyOf))
  return [
    ...selected.map((variant) => ({ ...(byKey.get(keyOf(variant)) || {}), ...variant, enabled: variant.enabled !== false })),
    ...existing
      .filter((variant) => !selectedKeys.has(keyOf(variant)) && !removable.has(String(variant.id)))
      .map((variant) => ({ ...variant, enabled: false })),
  ]
}
