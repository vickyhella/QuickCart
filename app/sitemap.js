import { storefrontCollections } from '@/lib/storefront-collections'
import { getPublishedCatalog } from '@/lib/storefront-catalog'
import { productCanonical, productUrl, storefrontOrigin } from '@/lib/storefront-seo'

// 站点地图内容变化很慢，按小时缓存，避免每次爬虫抓取都重新查询商品目录。
export const revalidate = 3600

export default async function sitemap() {
  const products = await getPublishedCatalog()
  const pages = ['/', '/all-products/', '/by-length/', '/by-shape/', '/size-guide/', '/how-to-apply/', '/what-you-will-get/', '/about-us/', '/shipping-policy/', '/refunds-returns/']
  return [
    ...Object.keys(storefrontCollections).map((slug) => ({ url: `${storefrontOrigin}/collections/${slug}/` })),
    ...pages.map((path) => ({ url: storefrontOrigin + path })),
    ...products.filter((product) => !product.seoNoIndex && productCanonical(product) === productUrl(product).href)
      .map((product) => ({ url: productUrl(product).href })),
  ]
}
