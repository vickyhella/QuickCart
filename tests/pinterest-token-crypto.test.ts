import assert from 'node:assert/strict'
import test from 'node:test'
import { decryptPinterestSecret, encryptPinterestSecret } from '../lib/pinterest-token-crypto.js'

const secret = 'test-payload-secret'

test('Pinterest credentials round-trip through AES-GCM encryption', () => {
  const encrypted = encryptPinterestSecret('pina_test_token', secret)
  assert.notEqual(encrypted, 'pina_test_token')
  assert.equal(decryptPinterestSecret(encrypted, secret), 'pina_test_token')
})

test('wrong keys and tampered values do not decrypt', () => {
  const encrypted = encryptPinterestSecret('pinr_refresh_token', secret)
  assert.equal(decryptPinterestSecret(encrypted, 'wrong-secret'), null)
  assert.equal(decryptPinterestSecret(`${encrypted.slice(0, -2)}xx`, secret), null)
  assert.equal(decryptPinterestSecret('', secret), '')
})
