import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ASKED, HEADERS, KEPT, place } from '../src/headers.ts'
import { answer, build } from '../tools/site.ts'
import { boxes, newId, parcel, type Parcel, putHere, type Stored } from '../tools/store.ts'
import { film, piece } from './made-up.ts'

let dir = '', films = '', data = '', path = ''
const box = (name: string, size: number) => { const b = new Uint8Array(size); new DataView(b.buffer).setUint32(0, size); b.set(new TextEncoder().encode(name), 4); return b }
const mp4 = (...names: string[]) => Buffer.concat(names.map((n, i) => box(n, 100 + i)))
const hash = (b: Uint8Array) => new Bun.CryptoHasher('sha256').update(b).digest('hex')
const makeFilm = async (bytes: Uint8Array, change: object = {}) => {
  const at = join(films, 'made-up'); await mkdir(at, { recursive: true })
  await writeFile(join(at, 'film.mp4'), bytes); await writeFile(join(at, 'words.vtt'), 'WEBVTT\n'); await writeFile(join(at, 'still.jpg'), new Uint8Array([0xff, 0xd8, 1])); await writeFile(join(at, 'record.json'), JSON.stringify({ ...film, bytes: bytes.length, sha256: hash(bytes), ...change }))
}
const get = (url: string, headers: Record<string, string> = {}) => answer(new Request(`http://127.0.0.1${url}`, { headers }), { site: join(dir, 'out'), data })
const good = async (): Promise<Parcel> => { const p = await parcel(path, films); if (Array.isArray(p)) throw new Error(p.join('\n')); return p }

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'leitfaden-test-')); films = join(dir, 'films'); data = join(dir, 'data'); path = join(dir, 'piece.json')
  await makeFilm(mp4('ftyp', 'moov', 'mdat')); await writeFile(path, JSON.stringify(piece())); await writeFile(join(dir, 'plan.png'), new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])); await build(join(dir, 'out'))
})
afterAll(() => rm(dir, { recursive: true, force: true }))

describe('putting a piece', () => {
  test('the first time it gets an address, which is written into the piece and stays', async () => {
    const p = await good(), first = await putHere(p, data); expect(first).toMatchObject({ version: 1, changed: true }); expect(p.id).toMatch(/^[a-z0-9]{16}$/)
    expect((await Bun.file(path).text())).toBe(JSON.stringify(piece()).replace('"scenario/1",', `"scenario/1", "id": "${p.id}",`)); expect((await good()).id).toBe(p.id)
  })
  test('unchanged it makes no new version; changed it does, and the old one stays as it was', async () => {
    const p = await good(); expect(await putHere(p, data)).toEqual({ version: 1, changed: false, sent: 0 })
    const raw = await Bun.file(path).json(); raw.arranged.label = 'Another name'; await writeFile(path, JSON.stringify(raw))
    expect(await putHere(await good(), data)).toMatchObject({ version: 2, changed: true, sent: 0 })
    const at = join(data, 'pieces', p.id); expect((await readdir(at)).sort()).toEqual(['1.json', '2.json', 'now.json']); expect((await Bun.file(join(at, '1.json')).json()).arranged.label).toBe('Drive anywhere'); expect((await Bun.file(join(at, 'now.json')).json()).version).toBe(2)
  })
  test('what is told about it stays with its maker', async () => { const p = await good(), text = await Bun.file(join(data, 'pieces', p.id, 'now.json')).text(); expect(text).not.toContain('Made up.'); expect(text).not.toContain('told') })
  test('a film that is not the one its record tells of is refused', async () => { await makeFilm(mp4('ftyp', 'moov', 'mdat'), { sha256: '0'.repeat(64) }); expect(await parcel(path, films)).toEqual([expect.stringMatching(/not the one its record tells of/)]) })
  test('a film with its table at the end is refused, and what is no film too', async () => {
    await makeFilm(mp4('ftyp', 'mdat', 'moov')); expect(await parcel(path, films)).toEqual([expect.stringMatching(/table at the end/)])
    await makeFilm(new TextEncoder().encode('<html>no film at all</html>')); expect(await parcel(path, films)).toEqual([expect.stringMatching(/is no MP4/)]); await makeFilm(mp4('ftyp', 'moov', 'mdat'))
  })
  test('a picture that is none is refused', async () => { const b = await Bun.file(join(dir, 'plan.png')).bytes(); await writeFile(join(dir, 'plan.png'), '<svg onload="alert(1)">'); expect(await parcel(path, films)).toEqual([expect.stringMatching(/is no PNG, JPEG or WebP/)]); await writeFile(join(dir, 'plan.png'), b) })
  test('a file that does not read is told, not thrown', async () => { await writeFile(join(dir, 'bad.json'), '{'); expect(await parcel(join(dir, 'bad.json'), films)).toEqual([expect.stringMatching(/does not read/)]) })
  test('with new captions only the captions are sent again, under a new name', async () => {
    const p = await good(); await putHere(p, data); await writeFile(join(films, 'made-up', 'words.vtt'), 'WEBVTT\n\nnew\n'); const q = await good()
    expect(q.stored.films['made-up']!.file).toBe(p.stored.films['made-up']!.file); expect(q.stored.films['made-up']!.words).not.toBe(p.stored.films['made-up']!.words); expect((await putHere(q, data)).sent).toBe(12)
  })
  test('addresses are never the same twice', () => expect(new Set(Array.from({ length: 500 }, newId)).size).toBe(500))
  test('the boxes of a file are read, and a broken one ends nothing', async () => { await writeFile(join(dir, 'x'), new Uint8Array(40)); expect(await boxes(join(dir, 'x'))).toEqual([]) })
})

describe('the site', () => {
  test('a piece\'s address gets the page, with every header', async () => { for (const a of ['/abc', '/abc@2', '/', '/no/such/thing']) { const r = await get(a); expect([r.status, r.headers.get('content-type')]).toEqual([200, expect.stringContaining('text/html')]); for (const [k, v] of Object.entries(HEADERS)) expect(r.headers.get(k)).toBe(v) } })
  test('a film is sent in parts', async () => {
    const f = Object.values((await Bun.file(join(data, 'pieces', (await good()).id, 'now.json')).json() as Stored).films)[0]!, url = f.file
    const part = await get(url, { range: 'bytes=4-7' }); expect([part.status, part.headers.get('content-range'), await part.text(), part.headers.get('cache-control')]).toEqual([206, 'bytes 4-7/303', 'ftyp', KEPT])
    expect((await get(url, { range: 'bytes=999-' })).status).toBe(416); expect((await get(url)).headers.get('content-type')).toBe('video/mp4')
  })
  test('what is not there is a 404 that nobody keeps, and nothing outside the folders is reached', async () => {
    for (const a of ['/files/none.mp4', '/pieces/none/now.json', '/pieces/none/1.json', '/site/none.js', '/files/%2e%2e/%2e%2e/piece.json', '/files/..%2f..%2fpiece.json']) { const r = await get(a); expect([a, r.status, r.headers.get('cache-control')]).toEqual([a, a.includes('%2e%2e/%2e') ? 200 : 404, a.includes('%2e%2e/%2e') ? ASKED : null]) }
  })
  test('the server\'s own file says the same as the test server', async () => {
    const caddy = await Bun.file(join(import.meta.dir, '../deploy/leitfaden.caddy')).text(); for (const [k, v] of Object.entries(HEADERS)) expect(caddy).toContain(`\t\t${k} "${v}"`)
    expect(caddy.match(new RegExp(`header @kept Cache-Control "${KEPT}"`, 'g'))).toHaveLength(2); expect([...caddy.matchAll(/^\thandle (\S+) \{/gm)].map(m => m[1])).toEqual(['/files/*', '/pieces/*', '/site/*'])
    expect([place('/files/a.mp4').cache, place('/pieces/a/now.json').cache, place('/pieces/a/12.json').cache, place('/site/page.js').cache]).toEqual([KEPT, ASKED, KEPT, ASKED])
  })
  test('the page holds no address of a third party', async () => { const js = await Bun.file(join(dir, 'out/site/page.js')).text(), css = await Bun.file(join(dir, 'out/site/page.css')).text(); expect([...(js + css).matchAll(/https?:\/\/[\w.-]+/g)].map(m => m[0]).filter(u => !['http://www.w3.org', 'https://synergon.mightwork.ai', 'https://...'].includes(u))).toEqual([]) })
})
