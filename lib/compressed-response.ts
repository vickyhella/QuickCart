// Next.js already compresses text route-handler responses (its `compress` middleware,
// on by default) and strips any Content-Encoding set by the handler. Serving a
// pre-gzipped body therefore reaches the browser without the header, so the client
// parses raw gzip bytes and throws "Unexpected token ... is not valid JSON".
// Keep this helper as the single place that builds plain text responses.
export function textResponse(_request: Request, body: string, headers: Record<string, string>) {
  return new Response(body, { headers })
}
