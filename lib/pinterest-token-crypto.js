import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const VERSION = 'v1'

function keyFor(secret) {
  return createHash('sha256').update(String(secret || '')).digest()
}

export function encryptPinterestSecret(value, secret) {
  if (!value) return ''
  if (!secret) throw new Error('PAYLOAD_SECRET is required to encrypt Pinterest credentials.')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(secret), iv)
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.')
}

export function decryptPinterestSecret(value, secret) {
  if (!value) return ''
  if (!secret) return null
  const [version, iv, tag, encrypted] = String(value).split('.')
  if (version !== VERSION || !iv || !tag || !encrypted) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyFor(secret), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
