#!/usr/bin/env bun
// What the login that can only release may ask of the server: what is live, and to release an archive. It lies on the server in a folder
// of root's, put there by deploy/release-login.sh over the administrator's login, and runs there as root; sshd starts it whatever the client
// typed. The first line that comes in is the ask, in JSON; behind it, for a release, comes the archive. Nothing of an ask is run: each word
// has its shape, and the script it goes into is this file's own (release-on-server.ts), the one the administrator's login uses too.
import { join } from 'node:path'
import { activeReleaseScript, RELEASES_DIR, releaseScript, type OnServer } from './release-on-server.ts'

/** The files of this program, side by side here and on the server. */
export const PROGRAM_FILES = ['release-login-server.ts', 'release-on-server.ts'] as const
/** One sum over them. Who asks says the sum of its own: a server that has another version refuses, so that nobody releases by old steps. */
export const programDigest = async (folder: string): Promise<string> => {
  const hasher = new Bun.CryptoHasher('sha256')
  for (const file of PROGRAM_FILES) hasher.update(`${file}\0${(await Bun.file(join(folder, file)).text()).replaceAll('\r\n', '\n')}\0`)
  return hasher.digest('hex')
}

export type Ask = { readonly do: 'look'; readonly program: string }
  | { readonly do: 'release'; readonly program: string; readonly release: OnServer & { readonly expectedActiveRelease: string } }

const SUM = /^[a-f0-9]{64}$/, COMMIT = /^[a-f0-9]{40}$/, RELEASE = /^\d{8}T\d{6}Z-[a-f0-9]{10}-[a-f0-9]{10}$/, PACKAGE = /^packages\/[a-z0-9]+(?:-[a-z0-9]+)*$/
const MOST_LINE = 10_000, MOST_BYTES = 500_000_000, LINE_WITHIN = 30_000

const fields = (x: unknown, names: ReadonlyArray<string>): Record<string, unknown> => {
  if (typeof x !== 'object' || x === null || Array.isArray(x) || Object.keys(x).sort().join() !== [...names].sort().join()) throw new Error(`An ask holds ${names.join(', ')} and nothing else`)
  return x as Record<string, unknown>
}
const text = (of: Record<string, unknown>, name: string, shape: RegExp): string => {
  const value = of[name]
  if (typeof value !== 'string' || !shape.test(value)) throw new Error(`"${name}" has not its shape`)
  return value
}
const folders = (of: Record<string, unknown>, name: string): string[] => {
  const value = of[name]
  if (!Array.isArray(value) || value.length > 100 || !value.every(each => typeof each === 'string' && PACKAGE.test(each))) throw new Error(`"${name}" is no list of packages`)
  return value as string[]
}
export const readAsk = (line: string): Ask => {
  const x: unknown = JSON.parse(line)
  if ((x as { do?: unknown } | null)?.do === 'look') return { do: 'look', program: text(fields(x, ['do', 'program']), 'program', SUM) }
  const ask = fields(x, ['do', 'program', 'release'])
  if (ask.do !== 'release') throw new Error('This login can look at what is live and release, and nothing else')
  const its = fields(ask.release, ['releaseId', 'knowledgeRevision', 'dependencyPackagesDigest', 'lockChecksum', 'archiveChecksum', 'expectedActiveRelease', 'packages', 'manifestsOnly'])
  return { do: 'release', program: text(ask, 'program', SUM), release: {
    releaseId: text(its, 'releaseId', RELEASE), knowledgeRevision: text(its, 'knowledgeRevision', COMMIT),
    dependencyPackagesDigest: text(its, 'dependencyPackagesDigest', SUM), lockChecksum: text(its, 'lockChecksum', SUM), archiveChecksum: text(its, 'archiveChecksum', SUM),
    expectedActiveRelease: text(its, 'expectedActiveRelease', RELEASE), packages: folders(its, 'packages'), manifestsOnly: folders(its, 'manifestsOnly'),
  } }
}

/** The server's own journal: what was asked and what became of it. */
const log = (what: string): void => { Bun.spawnSync(['/usr/bin/logger', '-t', 'leitbild-release', what]) }
const refuse = (why: string): never => { log(`refused: ${why.slice(0, 200)}`); console.error(`Refused: ${why}`); process.exit(1) }
const shell = <In extends 'ignore' | 'pipe'>(script: string, stdin: In) => Bun.spawn(['/bin/bash', '-c', script], {
  cwd: '/', env: { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', HOME: '/root', LANG: 'C.UTF-8' }, stdin, stdout: 'inherit', stderr: 'inherit',
})

const main = async (): Promise<void> => {
  const reader = Bun.stdin.stream().getReader(), late = setTimeout(() => refuse('nothing was asked for in time'), LINE_WITHIN)
  let held = Buffer.alloc(0), end = -1
  while (end < 0) {
    const { done, value } = await reader.read()
    if (done) return refuse('no ask came')
    held = Buffer.concat([held, value]), end = held.indexOf(10)
    if (end > MOST_LINE || (end < 0 && held.length > MOST_LINE)) return refuse('the ask is too long')
  }
  clearTimeout(late)
  let ask: Ask
  try { ask = readAsk(held.toString('utf8', 0, end)) } catch (error) { return refuse(error instanceof Error ? error.message : String(error)) }
  if (ask.program !== await programDigest(import.meta.dir)) return refuse('the steps of a release have changed: put them on the server first, over the administrator\'s login (deploy/release-login.sh --put)')
  if (ask.do === 'look') process.exit(await shell(activeReleaseScript, 'ignore').exited)

  const { release } = ask
  log(`begins: ${release.releaseId}`)
  // It lies beside the releases until it is unpacked there.
  const child = shell(releaseScript(release, `${RELEASES_DIR}/.upload-${release.releaseId}.tgz`, false, true), 'pipe')
  const passOn = async (): Promise<void> => {
    let bytes = 0
    const sends = async (part: Uint8Array): Promise<void> => {
      if ((bytes += part.length) > MOST_BYTES) { console.error(`The archive is larger than ${MOST_BYTES} bytes`); child.kill(); return }
      child.stdin.write(part)
      await child.stdin.flush()
    }
    if (held.length > end + 1) await sends(held.subarray(end + 1))
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      await sends(value)
    }
    await child.stdin.end()
  }
  // The script may stop before it has read all: then nobody waits for the rest.
  await Promise.race([passOn().catch(() => undefined).then(() => child.exited), child.exited])
  const code = await child.exited
  log(`${code === 0 ? 'done' : `failed (${code})`}: ${release.releaseId}`)
  process.exit(code)
}

if (import.meta.main) await main()
