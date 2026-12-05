import { getEnvironmentVariable } from './environment-config'

const parse = (value) => String(value || '').split(',').map((item) => item.trim()).filter(Boolean)

/**
 * Admin-managed notification recipients with the environment variable as fallback.
 * Used by order emails and contact-form notifications.
 */
export async function getStoreNotificationRecipients(payload, env = process.env) {
  try {
    const settings = await payload.findGlobal({ slug: 'marketing-settings', depth: 0, overrideAccess: true })
    const configured = parse(settings?.storeNotificationEmail)
    if (configured.length) return configured
  } catch (error) {
    console.error('Store notification email unavailable; using environment fallback.', error)
  }
  return parse(getEnvironmentVariable('ORDER_NOTIFICATION_EMAIL', env))
}
