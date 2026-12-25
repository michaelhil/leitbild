// What the site says about itself with every answer. The test server sends these, and a test holds the server's own file to them.
export const HEADERS: Readonly<Record<string, string>> = {
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; frame-src https://synergon.mightwork.ai; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}
export const KEPT = 'public, max-age=31536000, immutable'
export const ASKED = 'no-cache'
/** Where a path of the site lies: in which folder, and how long a browser may keep it. Every other path is a piece's address and gets the page. */
export const place = (path: string): { readonly in: 'data' | 'site'; readonly file: string; readonly cache: string } =>
  path.startsWith('/files/') || /^\/pieces\/[\w-]+\/\d+\.json$/.test(path) ? { in: 'data', file: path, cache: KEPT }
    : path.startsWith('/pieces/') ? { in: 'data', file: path, cache: ASKED }
      : path.startsWith('/site/') ? { in: 'site', file: path, cache: ASKED } : { in: 'site', file: '/site/index.html', cache: ASKED }
