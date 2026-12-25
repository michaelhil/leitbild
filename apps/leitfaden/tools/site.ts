// Builds the page into a folder, and shows a site on this computer as the server does.
import { copyFile, mkdir } from 'node:fs/promises'
import { join, normalize } from 'node:path'
import { HEADERS, place } from '../src/headers.ts'

const SRC = join(import.meta.dir, '../src')
export const build = async (out: string): Promise<void> => {
  const site = join(out, 'site'); await mkdir(site, { recursive: true })
  const made = await Bun.build({ entrypoints: [join(SRC, 'page.ts')], target: 'browser', minify: true, naming: 'page.js', outdir: site })
  if (!made.success) throw new AggregateError(made.logs, 'the page does not build')
  for (const f of ['index.html', 'page.css', 'icon.svg']) await copyFile(join(SRC, f), join(site, f))
}
/** Answers one request from the two folders. */
export const answer = async (request: Request, folders: { readonly site: string; readonly data: string }): Promise<Response> => {
  const path = decodeURIComponent(new URL(request.url).pathname), at = place(path), base = folders[at.in], full = join(base, normalize(at.file)), headers = { ...HEADERS }
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers })
  const file = Bun.file(full); if (!full.startsWith(normalize(base)) || !await file.exists()) return new Response('There is nothing here.', { status: 404, headers })
  const kept = { ...headers, 'Cache-Control': at.cache, 'Content-Type': full.endsWith('.vtt') ? 'text/vtt; charset=utf-8' : file.type, 'Accept-Ranges': 'bytes' }
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
  if (!range || (!range[1] && !range[2])) return new Response(file, { headers: kept })
  const from = range[1] ? Number(range[1]) : Math.max(0, file.size - Number(range[2])), to = range[1] && range[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1
  if (from > to) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${file.size}` } })
  return new Response(file.slice(from, to + 1), { status: 206, headers: { ...kept, 'Content-Range': `bytes ${from}-${to}/${file.size}` } })
}
export const serve = (folders: { readonly site: string; readonly data: string }, port = 0) => Bun.serve({ hostname: '127.0.0.1', port, idleTimeout: 60, fetch: r => answer(r, folders) })
