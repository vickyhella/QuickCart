import { getHomepageSettings } from '@/lib/homepage-settings'

export async function GET() {
  return Response.json(await getHomepageSettings(), {
    headers: { 'Cache-Control': 'public, max-age=60, s-maxage=900, stale-while-revalidate=86400' },
  })
}
