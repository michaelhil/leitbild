// The two scripts that run on the server, against a made-up server in a folder: stand-ins for Caddy, systemd and the lock.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmod, mkdir, mkdtemp, readdir, readlink, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const DEPLOY = resolve(import.meta.dir, '../deploy'), windows = process.platform === 'win32'
const git = windows ? resolve(Bun.spawnSync(['git', '--exec-path']).stdout.toString().trim(), '../../../usr/bin') : '', bash = windows ? join(git, 'bash.exe') : 'bash'
let dir = '', root = '', etc = '', log = ''
const read = (path: string) => Bun.file(path).text().catch(() => undefined)
const stub = async (name: string, text: string) => { const f = join(dir, 'bin', name); await writeFile(f, `#!/bin/bash\n${text}\n`); await chmod(f, 0o755) }
const start = async (script: string, ...words: string[]) => {
  const file = join(dir, script); await writeFile(file, (await Bun.file(join(DEPLOY, script)).text()).replaceAll('\r\n', '\n'))
  const slash = (p: string) => p.replaceAll('\\', '/'), unix = (p: string) => windows ? slash(p).replace(/^([A-Za-z]):/, (_, d: string) => `/${d.toLowerCase()}`) : p
  const child = Bun.spawn([bash, slash(file), ...words.map(unix)], { env: { ...process.env, PATH: `${unix(join(dir, 'bin'))}:${windows ? '/usr/bin' : process.env.PATH}`, LEITFADEN_ROOT: unix(root), CADDY_ETC: unix(etc), CADDY_LOCK: unix(join(dir, 'caddy.lock')), LOG: unix(log) }, stdout: 'pipe', stderr: 'pipe' })
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]); return { code, out: out + err }
}
const parcel = async (name: string, files: Record<string, string>) => { const at = join(dir, name); for (const [f, text] of Object.entries(files)) { await mkdir(join(at, f, '..'), { recursive: true }); await writeFile(join(at, f), text) } return at }
const release = (page: string, site = 'site one') => parcel(`r-${page}-${site.replace(' ', '')}`, { 'site/page.js': page, 'site/index.html': 'page', 'leitfaden.caddy': site })
// Windows lets only some people make a link: there a file that holds its target stands in for it.
const current = () => windows ? Bun.file(join(root, 'current')).text() : readlink(join(root, 'current')), live = async () => read(join(root, await current(), 'site/page.js')), siteFile = () => read(join(etc, 'managed-sites/leitfaden.caddy'))

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'leitfaden-server-')); root = join(dir, 'srv'); etc = join(dir, 'etc'); log = join(dir, 'log')
  await mkdir(join(dir, 'bin')); await mkdir(join(etc, 'managed-sites'), { recursive: true }); await writeFile(join(etc, 'Caddyfile'), '{\n}\nimport /etc/caddy/managed-sites/*.caddy\n'); await writeFile(join(etc, 'managed-sites/other.caddy'), 'other')
  await stub('flock', 'exit 0'); await stub('systemctl', 'echo "$*" >>"$LOG"; if [ "$1" = is-active ]; then echo active; fi'); await stub('caddy', 'if grep -q broken "$CADDY_ETC"/managed-sites/*.caddy; then echo "Error: broken"; exit 1; fi')
  if (windows) { await stub('ln', 'printf %s "$2" >"$3"'); await stub('readlink', 'cat "$1" 2>/dev/null') }
})
afterEach(() => rm(dir, { recursive: true, force: true }))

test('the first release sets the site up; a second with the same site file leaves Caddy alone', async () => {
  const a = await start('release.sh', await release('one'), 'r1'); expect(a).toMatchObject({ code: 0, out: expect.stringContaining('Release r1 is live.') })
  expect([await live(), await siteFile(), (await readdir(join(root, 'data'))).sort()]).toEqual(['one', 'site one', ['files', 'pieces']]); expect((await read(log))!.match(/reload/g)).toHaveLength(1)
  expect((await start('release.sh', await release('two'), 'r2')).code).toBe(0); expect(await live()).toBe('two'); expect((await read(log))!.match(/reload/g)).toHaveLength(1)
  expect((await start('release.sh', await release('three'), 'r3')).code).toBe(0); expect((await readdir(join(root, 'releases'))).sort()).toEqual(['r2', 'r3']); expect(await current()).toBe('releases/r3')
})
test('a site file that Caddy does not take is taken back, and the old release stays', async () => {
  await start('release.sh', await release('one'), 'r1'); const b = await start('release.sh', await release('two', 'broken one'), 'r2')
  expect(b.code).toBe(1); expect(b.out).toContain('the old state is back'); expect([await live(), await siteFile(), await readdir(join(root, 'releases')), await read(join(etc, 'managed-sites/other.caddy'))]).toEqual(['one', 'site one', ['r1'], 'other'])
  expect((await read(log))!.match(/reload/g)).toHaveLength(1)
})
test('a reload that fails brings the old file back, and Caddy takes that', async () => {
  await start('release.sh', await release('one'), 'r1'); await stub('systemctl', 'echo "$*" >>"$LOG"; if [ "$1" = reload ] && grep -q two "$CADDY_ETC/managed-sites/leitfaden.caddy"; then exit 1; fi; if [ "$1" = is-active ]; then echo active; fi')
  expect((await start('release.sh', await release('two', 'site two'), 'r2')).code).toBe(1); expect([await live(), await siteFile()]).toEqual(['one', 'site one']); expect((await read(log))!.match(/reload/g)).toHaveLength(3)
})
test('a release that broke off before Caddy had taken the file is made good by the next', async () => {
  await start('release.sh', await release('one'), 'r1'); await rm(join(root, '.caddy-has')); expect((await start('release.sh', await release('two'), 'r2')).code).toBe(0); expect((await read(log))!.match(/reload/g)).toHaveLength(2)
})
test('a first release that Caddy does not take leaves no site file behind', async () => { expect((await start('release.sh', await release('one', 'broken one'), 'r1')).code).toBe(1); expect(await siteFile()).toBeUndefined() })
test('a Caddy that does not read this folder is left alone', async () => { await writeFile(join(etc, 'Caddyfile'), '{\n}\n'); expect((await start('release.sh', await release('one'), 'r1')).code).toBe(1); expect(await siteFile()).toBeUndefined() })
test('a piece is taken in, with now.json last; the same version is refused; a film that is there stays as it is', async () => {
  const one = await parcel('p1', { 'pieces/abc/1.json': 'v1', 'pieces/abc/now.json': 'v1', 'files/f1.mp4': 'film', 'files/p.png': 'picture' })
  expect(await start('put.sh', one, 'abc', '1')).toMatchObject({ code: 1, out: expect.stringContaining('not set up here yet') })
  await start('release.sh', await release('one'), 'r1'); expect(await start('put.sh', one, 'abc', '1')).toMatchObject({ code: 0, out: expect.stringContaining('Version 1 of abc is live.') })
  const data = join(root, 'data'); expect([await read(join(data, 'pieces/abc/now.json')), await read(join(data, 'files/f1.mp4')), await read(join(data, 'files/p.png')), (await readdir(data)).sort()]).toEqual(['v1', 'film', 'picture', ['files', 'pieces']])
  const two = await parcel('p2', { 'pieces/abc/2.json': 'v2', 'pieces/abc/now.json': 'v2', 'files/f1.mp4': 'other' }); expect((await start('put.sh', two, 'abc', '1')).code).toBe(1); expect((await start('put.sh', two, 'abc', '2')).code).toBe(0)
  expect([await read(join(data, 'pieces/abc/now.json')), await read(join(data, 'pieces/abc/1.json')), await read(join(data, 'files/f1.mp4'))]).toEqual(['v2', 'v1', 'film'])
})
