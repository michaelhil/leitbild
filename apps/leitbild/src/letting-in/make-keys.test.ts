import { expect, test } from 'bun:test'
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const program = join(import.meta.dir, 'make-keys.ts')
const run = async (...args: string[]) => {
  const child = Bun.spawn([process.execPath, program, ...args], { stdout: 'pipe', stderr: 'pipe' })
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  return { out, err, code }
}

test('each key goes into the file of the program that needs it, nothing of it is shown, and none is written over', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'leitbild-keys-')), [host, sessions] = ['host.env', 'sessions.env'].map(name => join(folder, name)) as [string, string]
  try {
    expect(await run(folder)).toEqual({ out: `written\n${host}\n${sessions}\n`, err: '', code: 0 })
    const signs = await readFile(host, 'utf8'), checks = await readFile(sessions, 'utf8')
    // The server of the sessions has the second half of the pair and never the first.
    expect(/^LETTING_IN_SIGNING_KEY=[\w-]{43}\.([\w-]{43})\n$/.exec(signs)?.[1] === /^LETTING_IN_CHECKING_KEY=([\w-]{43})\n$/.exec(checks)?.[1]).toBe(true)
    expect(/^LETTING_IN_CHECKING_KEY=[\w-]{43}\n$/.test(checks)).toBe(true)
    if (process.platform !== 'win32') for (const path of [host, sessions]) expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await run(folder)).toEqual({ out: '', err: `${host} is there already: nothing was made or changed\n`, code: 1 })
    expect(await readFile(host, 'utf8') === signs && await readFile(sessions, 'utf8') === checks).toBe(true)
    // Where only the second is there, the first is not left behind.
    await rm(host)
    expect((await run(folder)).code).toBe(1)
    expect(await readdir(folder)).toEqual(['sessions.env'])
    await rm(sessions)
    await writeFile(host, 'SITES_THAT_MAY_COME=\n')
    expect((await run(folder)).err).toContain('there already')
    expect(await readFile(host, 'utf8')).toBe('SITES_THAT_MAY_COME=\n')
  } finally { await rm(folder, { recursive: true, force: true }) }
})
