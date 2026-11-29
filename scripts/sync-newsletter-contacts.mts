const apply = process.argv.includes('--apply')
process.env.NODE_ENV = 'production'
process.env.QUICKCART_ENVIRONMENT ||= 'production'

const { getPayload } = await import('payload')
const { default: config } = await import('../payload.config')
const { syncNewsletterContact } = await import('../lib/resend-contacts.js')

const payload = await getPayload({ config })
const mask = (email: string) => String(email || '').replace(/^(.).*(@.*)$/, '$1***$2')

let page = 1
let total = 0
let synced = 0
let skipped = 0
let failed = 0

while (true) {
  const result = await payload.find({
    collection: 'newsletter-subscribers',
    limit: 100,
    page,
    depth: 0,
    sort: 'createdAt',
    overrideAccess: true,
  })

  for (const subscriber of result.docs) {
    total += 1
    if (!apply) {
      console.info(`[preview] ${mask(subscriber.email)} — ${subscriber.status}`)
      continue
    }
    try {
      const sync = await syncNewsletterContact(subscriber.email, { status: subscriber.status })
      if (sync.synced) {
        synced += 1
        if (synced % 25 === 0) console.info(`Synced ${synced}/${total}...`)
      } else {
        skipped += 1
        console.info(`Skipped ${mask(subscriber.email)}: ${sync.reason || 'unknown'}`)
      }
    } catch (error) {
      failed += 1
      console.error(`Failed ${mask(subscriber.email)}:`, error)
    }
  }

  if (!result.hasNextPage) break
  page += 1
}

console.info({ apply, total, synced, skipped, failed })
if (!apply) console.info('Preview only. Add --apply to create/update Resend contacts.')
process.exit(failed ? 1 : 0)
