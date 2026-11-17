// Route handlers and Response objects bypass Next.js response compression, so large
// text payloads reach the browser uncompressed. Compress them here when the client
// accepts gzip; Netlify passes an existing Content-Encoding through untouched.
export function textResponse(request: Request, body: string, headers: Record<string, string>) {
  const merged = new Headers(headers)
  merged.set('Vary', 'Accept-Encoding')
  const acceptsGzip = /\bgzip\b/i.test(request.headers.get('accept-encoding') || '')
  if (!acceptsGzip) return new Response(body, { headers: merged })
  merged.set('Content-Encoding', 'gzip')
  const stream = new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream, { headers: merged })
}
