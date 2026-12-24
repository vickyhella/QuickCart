import { storefrontOrigin } from '@/lib/storefront-seo'

// 训练类与高频抓取类爬虫对成交没有帮助，却会持续消耗渲染与函数额度。
// 需要恢复某个爬虫时，从下面列表移除对应 userAgent 即可。
const heavyCrawlers = [
  'GPTBot',
  'ClaudeBot',
  'anthropic-ai',
  'CCBot',
  'Bytespider',
  'Amazonbot',
  'meta-externalagent',
  'Diffbot',
  'ImagesiftBot',
  'cohere-ai',
  'Applebot-Extended',
]

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin/',
          '/studio/',
          '/api/',
          '/search',
          // 筛选、分页和变体参数会生成大量重复 URL，限制抓取可减少目录页渲染。
          '/*page=',
          '/*length=',
          '/*shape=',
          '/*color=',
          '/*sale=',
          '/*isNew=',
          // 注意：不要屏蔽 ?variant=。Merchant / Pinterest Feed 的商品落地链接使用
          // /product/<slug>/?variant=<id>，屏蔽后 Googlebot 无法抓取变体商品页。
        ],
      },
      ...heavyCrawlers.map((userAgent) => ({ userAgent, disallow: '/' })),
    ],
    sitemap: `${storefrontOrigin}/sitemap.xml`,
  }
}
