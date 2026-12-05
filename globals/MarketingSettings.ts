import { isAdminUser } from '../lib/admin-access'
import type { GlobalConfig } from 'payload'
import { shippingCountries } from '../lib/countries'
import { productTemplateRefreshFields } from '../lib/product-template-sync'
import { setMarketingSettingsForRequest } from '../lib/marketing-settings-request'
import { invalidateStorefront, STOREFRONT_PRODUCTS_TAG, STOREFRONT_SETTINGS_TAG } from '../lib/storefront-cache'

export const MarketingSettings: GlobalConfig = {
  slug: 'marketing-settings',
  label: 'Marketing settings',
  admin: { group: false },
  access: {
    read: ({ req }) => isAdminUser(req.user),
    update: ({ req }) => isAdminUser(req.user),
  },
  hooks: {
    afterChange: [async ({ doc, previousDoc, req }) => {
      const previous = (previousDoc || {}) as Record<string, any>
      const next = doc as Record<string, any>
      // Product hooks in this transaction must see the newly saved templates.
      setMarketingSettingsForRequest(req, next)
      await invalidateStorefront(STOREFRONT_SETTINGS_TAG)
      if (previous.newArrivalDays !== next.newArrivalDays) await invalidateStorefront(STOREFRONT_PRODUCTS_TAG)
      const templateKeys = ['studioDescriptionTemplate', 'productTitleTemplate', 'productDescriptionTemplate']
      if (!templateKeys.some((key) => previous[key] !== next[key])) return doc

      const products = await req.payload.find({
        collection: 'products', limit: 10000, pagination: false, depth: 0, overrideAccess: true, req,
        select: {
          title: true, brand: true, category: true, description: true, descriptionMode: true,
          seoTitle: true, seoTitleMode: true, seoDescription: true, seoDescriptionMode: true,
          variants: { enabled: true, length: true, shape: true, size: true },
        },
      })
      for (const product of products.docs as Record<string, any>[]) {
        const data = productTemplateRefreshFields(product, previous, next)
        if (Object.keys(data).length) {
          await req.payload.update({ collection: 'products', id: product.id, data, depth: 0, overrideAccess: true, req })
        }
      }
      return doc
    }],
  },
  fields: [
    {
      name: 'availableCountries',
      type: 'select',
      hasMany: true,
      defaultValue: ['US', ...shippingCountries.filter(([code]) => code !== 'US').map(([code]) => code)],
      options: shippingCountries.map(([value, label]) => ({ value, label: `${label} (${value})` })),
      access: { update: () => false },
      admin: { hidden: true, readOnly: true, description: 'Archived storage. Checkout countries are maintained in config/shipping.json.' },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Homepage',
          fields: [
            { name: 'newArrivalDays', type: 'number', min: 0, max: 365, defaultValue: 30, admin: { description: 'Published products show the automatic New badge for this many days. Set to 0 to disable the automatic window; manually marked New products remain included.' } },
            { name: 'homepageFeatured', type: 'json', validate: (value: unknown) => {
              if (value == null) return true
              if (typeof value !== 'object' || Array.isArray(value)) return 'Enter a featured product configuration object.'
              const featured = value as { productKeys?: unknown; title?: unknown; description?: unknown }
              if (!Array.isArray(featured.productKeys) || featured.productKeys.length > 6 || featured.productKeys.some((key) => typeof key !== 'string' || !key.trim())) return 'Enter up to six product slugs or IDs as non-empty strings.'
              if (featured.title !== undefined && typeof featured.title !== 'string') return 'Title must be text.'
              if (featured.description !== undefined && typeof featured.description !== 'string') return 'Description must be text.'
              return true
            }, admin: { description: 'Homepage picks: { productKeys: [published product slug or ID, in display order], title, description }. Up to six products. Used when config/content-sources.json homepage is admin.' } },
            { name: 'homepageHeroEyebrow', type: 'text' },
            { name: 'homepageHeroTitle', type: 'text' },
            { name: 'homepageHeroDescription', type: 'textarea' },
            { name: 'homepageHeroButtonLabel', type: 'text' },
            { name: 'homepageHeroButtonHref', type: 'text' },
            { name: 'homepageHeroBadge', type: 'text' },
            { name: 'homepageHeroImage', type: 'upload', relationTo: 'media', admin: { description: 'Optional large image for the storefront homepage hero. If empty, the first published product image is used.' } },
            { name: 'homepageHeroImageAlt', type: 'text', admin: { description: 'Describe the hero image for screen readers. If empty, the selected product name is used.' } },
            { name: 'homepageHeroProduct', type: 'relationship', relationTo: 'products', admin: { description: 'Published product opened when customers click the hero image.' } },
            { name: 'homepageMysteryBoxImage', type: 'upload', relationTo: 'media', admin: { description: 'Optional Mystery Box banner image. If empty, the selected product image is used.' } },
            { name: 'homepageMysteryBoxImageAlt', type: 'text' },
            { name: 'homepageMysteryBoxEnabled', type: 'checkbox', defaultValue: false },
            { name: 'homepageMysteryBoxProduct', type: 'relationship', relationTo: 'products', admin: { description: 'Published Mystery Box product opened when customers click the banner.' } },
            { name: 'homepageMysteryBoxEyebrow', type: 'text', defaultValue: 'A little surprise, just for you' },
            { name: 'homepageMysteryBoxTitle', type: 'text', defaultValue: 'Meet your mystery box.' },
            { name: 'homepageMysteryBoxDescription', type: 'textarea', defaultValue: 'A curated set, a little unexpected, and always made to feel like you.' },
          ],
        },
        {
          label: 'Site identity',
          fields: [
            { name: 'siteBrandName', type: 'text', defaultValue: 'Ginny Nana' },
            { name: 'siteCustomerEmail', type: 'email', defaultValue: 'ginnynana@hotmail.com' },
            { name: 'storeNotificationEmail', type: 'text', admin: { description: 'Order and contact form notifications go to these addresses. Separate multiple addresses with commas. Leave blank to use ORDER_NOTIFICATION_EMAIL.' } },
            { name: 'siteSocialLinks', type: 'json', defaultValue: [] },
            { name: 'siteDefaultSeoTitle', type: 'text', defaultValue: 'Ginny Nana | Handmade Press-On Nails' },
            { name: 'siteDefaultSeoDescription', type: 'textarea', defaultValue: 'Natural-looking, reusable press-on nails designed for everyday elegance.' },
          ],
        },
        {
          label: 'SEO & Media',
          fields: [
            { name: 'studioDescriptionTemplate', type: 'textarea', defaultValue: '**{productName}**\n\nDiscover {productName} by {brand}, a press-on nail style for your everyday look.\n\nAvailable Length & Shape combinations: {availableLengthShapeCombinations}\n\nAvailable sizes: {availableSizes}\n\nChoose your preferred style and size before adding the product to your cart.', admin: { description: 'Product Studio Auto description template. Tokens: {brand}, {productType}, {productName}, {length}, {shape}, {availableLengthShapeCombinations}, {availableSizes}. Custom descriptions are not changed.' } },
            { name: 'productTitleTemplate', type: 'text', defaultValue: '{brand} {productName} — {availableLengthShapeCombinations}', admin: { description: 'Tokens: {brand}, {productType}, {productName}, {length}, {shape}, {size}, {availableLengthShapeCombinations}, {availableSizes}.' } },
            { name: 'productDescriptionTemplate', type: 'textarea', defaultValue: '{productName} press-on nails by {brand}, available in {availableLengthShapeCombinations} and sizes {availableSizes}.', admin: { description: 'Used when a product SEO description is blank. Tokens include {availableLengthShapeCombinations} and {availableSizes}.' } },
            { name: 'imageFilenameTemplate', type: 'text', defaultValue: '{brand}-{productType}-{productName}-{length}-{shape}-{number}', admin: { description: 'Tokens include {brand}, {productType}, {productName}, {length}, {shape}, and {number}.' } },
            { name: 'imageTitleTemplate', type: 'text', defaultValue: '{brand} {productName} {length} {shape} press-on nails' },
            { name: 'imageAltTemplate', type: 'text', defaultValue: '{brand} {productName} press-on nails in {length} length and {shape} shape' },
            { name: 'imageCaptionTemplate', type: 'text', defaultValue: '{productName} press-on nails by {brand}' },
            { name: 'compressImagesToWebP', type: 'checkbox', defaultValue: true, admin: { hidden: true, readOnly: true, description: 'Supported static image uploads are always converted to WebP.' } },
            { name: 'webpQuality', type: 'number', min: 1, max: 100, defaultValue: 82, admin: { description: 'WebP quality from 1 to 100. A value around 80–85 is a practical starting point.' } },
          ],
        },
        {
          label: 'Pinterest publishing',
          fields: [
            { name: 'pinterestTitleTemplate', type: 'text', defaultValue: '{productName} {length} {shape} Press-on Nails', admin: { description: 'Tokens: {brand}, {productName}, {productType}, {length}, {shape}, {size}.' } },
            { name: 'pinterestDescriptionTemplate', type: 'textarea', defaultValue: 'Shop {productName} press-on nails by {brand}. {length} length, {shape} shape.', admin: { description: 'Requires a connected Pinterest account in the Pinterest publishing screen. Cron publishing also requires CRON_SECRET.' } },
            { name: 'pinterestPublishingSetup', type: 'textarea', admin: { readOnly: true, description: 'Pinterest publishing setup instructions.' } },
            { name: 'pinterestConnection', type: 'json', admin: { hidden: true }, access: { read: () => false } },
          ],
        },
      ],
    },
  ],
}
