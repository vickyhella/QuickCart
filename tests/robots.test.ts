import assert from 'node:assert/strict'
import { test } from 'node:test'
import robots from '../app/robots.js'
import { productUrl } from '../lib/storefront-seo.js'

test('robots.txt allows crawling variant product landing pages', () => {
  const config = robots()
  const globalRule = config.rules.find((rule: any) => rule.userAgent === '*')
  assert.ok(globalRule, 'expected a wildcard rule for Googlebot / Googlebot-Image')
  assert.equal(globalRule.allow, '/')
  assert.ok(!globalRule.disallow.includes('/*variant='))

  const variantURL = productUrl({ slug: 'fix-autumn-brown-amber' } as any, { id: 'variant-1' } as any)
  assert.equal(variantURL.searchParams.get('variant'), 'variant-1')
  assert.ok(
    !globalRule.disallow.some((pattern: string) => pattern.endsWith('=') && variantURL.search.includes(pattern.slice(1))),
    'variant product URL must not match a disallow rule',
  )
})

test('robots.txt does not block Googlebot or Googlebot-Image', () => {
  const config = robots()
  const blockedAgents = config.rules
    .filter((rule: any) => rule.disallow === '/')
    .map((rule: any) => rule.userAgent.toLowerCase())
  assert.ok(!blockedAgents.includes('googlebot'))
  assert.ok(!blockedAgents.includes('googlebot-image'))
  assert.ok(config.sitemap.endsWith('/sitemap.xml'))
})
