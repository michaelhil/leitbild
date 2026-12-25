// What goes to the server, in one login each: a release of the page, or a piece with its files.
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { HEADERS } from '../src/headers.ts'
import { build } from './site.ts'
import { layOut, type Parcel, type Stored } from './store.ts'

export const SITE = 'https://leitfaden.mightwork.ai'
const HOST = process.env.LEITFADEN_SSH_HOST ?? 'samsinn', APP = resolve(import.meta.dir, '..'), DEPLOY = join(APP, 'deploy')
const NEIGHBOURS = ['https://leitbild.ai/', 'https://synergon.mightwork.ai/']

const run = async (...command: string[]): Promise<{ code: number; out: string }> => {
  const child = Bun.spawn(command, { cwd: APP, stdout: 'pipe', stderr: 'pipe' }), [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  return { code, out: (out + err).trim() }
}
/** On Windows Git's own ssh and tar: Windows' tar cannot set file modes. */
const program = async (name: 'ssh' | 'tar'): Promise<string> => process.platform === 'win32' ? resolve((await run('git', '--exec-path')).out, '../../../usr/bin', `${name}.exe`) : name
const lines = async (file: string): Promise<string> => (await Bun.file(join(DEPLOY, file)).text()).replaceAll('\r\n', '\n')
const inFolder = async <T>(f: (folder: string) => Promise<T>): Promise<T> => { const d = await mkdtemp(join(tmpdir(), 'leitfaden-')); try { return await f(d) } finally { await rm(d, { recursive: true, force: true }) } }

/** Packs a folder with the script that takes it in, sends both and lets the script run there. */
const send = async (folder: string, script: string, ...words: string[]): Promise<void> => {
  if (words.some(w => !/^[\w.-]+$/.test(w))) throw new Error('only plain words may go into a command')
  await writeFile(join(folder, 'do.sh'), await lines(script))
  await inFolder(async out => {
    const file = join(out, 'all.tar'), packed = await run(await program('tar'), '--force-local', '-cf', file.replaceAll('\\', '/'), '-C', folder.replaceAll('\\', '/'), '.')
    if (packed.code !== 0) throw new Error(`packing failed: ${packed.out}`)
    const command = `set -e; d=$(mktemp -d /tmp/leitfaden-XXXXXXXX); trap 'rm -rf -- "\${d:?}"' EXIT; tar -x --no-same-owner -C "$d"; bash "$d/do.sh" "$d" ${words.join(' ')}`
    const child = Bun.spawn([await program('ssh'), '-o', 'BatchMode=yes', HOST, command], { stdin: Bun.file(file), stdout: 'inherit', stderr: 'inherit' }), code = await child.exited
    if (code !== 0) throw new Error(`the server stopped with ${code}; look what is live before you send again`)
  })
}
const status = async (url: string): Promise<number> => (await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000) }).catch(() => undefined))?.status ?? 0

/** Builds the page and puts it live. Only code that is on main, committed and checked. */
export const release = async (): Promise<void> => {
  if ((await run('git', 'status', '--porcelain', '--', '.')).out) throw new Error('there are changes here that are not committed')
  if ((await run('git', 'fetch', '-q', 'origin', 'main')).code !== 0 || (await run('git', 'merge-base', '--is-ancestor', 'HEAD', 'origin/main')).code !== 0) throw new Error('this commit is not on main; only main is released')
  const checked = await run(process.execPath, 'run', 'check'); if (checked.code !== 0) throw new Error(`the check does not pass:\n${checked.out.split('\n').slice(-25).join('\n')}`)
  const commit = (await run('git', 'rev-parse', '--short=10', 'HEAD')).out, name = `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${commit}`
  const before = await Promise.all(NEIGHBOURS.map(status))
  await inFolder(async folder => {
    await build(folder); await writeFile(join(folder, 'leitfaden.caddy'), await lines('leitfaden.caddy')); await send(folder, 'release.sh', name)
    // The other two sites of the server first: whatever else is wrong can wait.
    const after = await Promise.all(NEIGHBOURS.map(status))
    NEIGHBOURS.forEach((n, i) => { if (before[i] !== after[i]) throw new Error(`${n} answered ${before[i]} before and ${after[i]} now: look at the server`) })
    const mine = await Bun.file(join(folder, 'site/page.js')).text()
    // The first time the certificate takes a moment.
    for (let k = 0; ; k++) {
      const got = await fetch(`${SITE}/site/page.js`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) }).catch(() => undefined)
      if (got?.ok && await got.text() === mine) break
      if (k >= 30) throw new Error(`${SITE} does not show the new page`)
      await Bun.sleep(3000)
    }
  })
  const page = await fetch(`${SITE}/nothing-here`), wrong = Object.entries(HEADERS).filter(([k, v]) => page.headers.get(k) !== v).map(([k]) => k), nothing = await fetch(`${SITE}/files/nothing.mp4`)
  if (page.status !== 200 || wrong.length) throw new Error(`the page answers ${page.status}${wrong.length ? `, and these headers are not as they should be: ${wrong.join(', ')}` : ''}`)
  if (nothing.status !== 404 || nothing.headers.get('cache-control')?.includes('immutable')) throw new Error('a film that is not there is not answered as it should be')
  console.log(`${SITE} shows the page of ${commit}.`)
}
/** Sends a piece: only the files that are not there yet, and at the end its own. */
export const putLive = async (p: Parcel): Promise<void> => {
  const got = await fetch(`${SITE}/pieces/${p.id}/now.json`, { cache: 'no-store' }); if (!got.ok && got.status !== 404) throw new Error(`${SITE} answers ${got.status}`)
  const now = got.ok ? await got.json() as Stored : undefined
  await inFolder(async folder => {
    await mkdir(join(folder, 'pieces'), { recursive: true })
    const { version, changed, sent } = await layOut(p, folder, now, async to => (await fetch(`${SITE}/${to}`, { method: 'HEAD' })).status === 200)
    if (!changed) { console.log(`Nothing changed; it is still version ${version}.\n${SITE}/${p.id}`); return }
    console.log(`Sending version ${version}, ${(sent / 1e6).toFixed(1)} MB ...`); await send(folder, 'put.sh', p.id, String(version))
    const there = await fetch(`${SITE}/pieces/${p.id}/now.json`, { cache: 'no-store' }).then(r => r.json()) as Stored; if (there.version !== version) throw new Error(`the site shows version ${there.version}, not ${version}`)
    for (const { to } of p.copies) { const part = await fetch(`${SITE}/${to}`, { headers: { Range: 'bytes=0-1' } }); if (part.status !== 206) throw new Error(`${to} answers ${part.status} instead of a part of the file`) }
    console.log(`${SITE}/${p.id}`)
  })
}
