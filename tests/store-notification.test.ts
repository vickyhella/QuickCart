import assert from 'node:assert/strict'
import test from 'node:test'
import { getStoreNotificationRecipients } from '../lib/store-notification.js'

const env = {
  NODE_ENV: 'production',
  QUICKCART_ENVIRONMENT: 'production',
  ORDER_NOTIFICATION_EMAIL: 'fallback@example.com',
} as const

test('Admin notification email overrides the environment fallback', async () => {
  const payload = {
    findGlobal: async () => ({ storeNotificationEmail: 'owner@example.com, ops@example.com' }),
  }
  assert.deepEqual(await getStoreNotificationRecipients(payload, env), ['owner@example.com', 'ops@example.com'])
})

test('environment fallback is used when the Admin field is blank', async () => {
  const payload = { findGlobal: async () => ({ storeNotificationEmail: '' }) }
  assert.deepEqual(await getStoreNotificationRecipients(payload, env), ['fallback@example.com'])
})
