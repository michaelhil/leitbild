// Starts a session of every scenario in a folder laid out as a release has it, lets it run some seconds, and says which do not: the release's own program of
// the sessions, with the release's own files and dependencies. Every other check runs in a whole checkout, where a file lies that a release may leave out:
// release 28 left one out, and every engine that needed it stood.
// A release does this before it is sent (deploy.ts). By hand, on a folder whose dependencies are installed:
//   bun apps/leitbild/scripts/start-scenarios.ts <folder> [scenario…]
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { type Answer, makeProof } from '@leitbild/scenario'

/** So many servers side by side, each with its share. s of real time that a session runs at its own pace, and that a server or an answer may take. */
const SERVERS = 3, RUNS = 5, TAKES = 90
export type Started = { readonly scenario: string; readonly fault?: string }

/** The scenarios of a release, by the names their files have. */
export const scenariosIn = async (folder: string): Promise<readonly string[]> =>
  (await readdir(join(folder, 'apps/world/src/scenarios'))).filter(name => name.endsWith('.json')).map(name => name.slice(0, -'.json'.length)).filter(name => name !== 'package').sort()

/** One server of the release on a folder of its own, and the scenarios it is to start, one after the other. */
const serverOf = async (folder: string, scenarios: readonly string[], started: (one: Started) => void): Promise<void> => {
  const data = await mkdtemp(join(tmpdir(), 'leitbild-scenarios-')), { publicKey, privateKey } = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
  // Each ends before the next begins, but its memory comes back later: here nobody waits for room.
  await Bun.write(join(data, 'limits.json'), '{"memory": null}')
  const { LETTING_IN_CHECKING_KEY: _key, LEITBILD_PROGRAMS_ROOT: _programs, LEITBILD_MAP_ROOT: _map, ...env } = process.env
  const server = Bun.spawn([process.execPath, '--no-env-file', 'apps/world/src/session-server/main.ts', '--data', data, '--port', '0'],
    { cwd: folder, env: { ...env, LETTING_IN_CHECKING_KEY: (await crypto.subtle.exportKey('jwk', publicKey)).x! }, stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' })
  let told = ''
  const reads = async (stream: ReadableStream<Uint8Array>): Promise<void> => { const text = new TextDecoder(); for await (const bytes of stream) told = (told + text.decode(bytes, { stream: true })).slice(-20_000) }
  const ends = Promise.all([reads(server.stdout), reads(server.stderr)])
  try {
    const until = performance.now() + TAKES * 1000
    let address: string | undefined
    while ((address = / sessions at (http\S+?);/.exec(told)?.[1]) === undefined) {
      if (server.exitCode !== null || performance.now() > until) throw new Error(`the server of the sessions did not begin:\n${told}`)
      await Bun.sleep(50)
    }
    const authorization = `Bearer ${await makeProof({ name: 'release', sort: 'person' }, Date.now() + 3_600_000, privateKey)}`
    const send = async (message: object): Promise<Answer> => await (await fetch(address, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(message), signal: AbortSignal.timeout(TAKES * 1000) })).json() as Answer
    for (const scenario of scenarios) started({ scenario, ...await runs(send, scenario).then(fault => (fault === undefined ? {} : { fault }), failure => ({ fault: `${String(failure)}\n${told}` })) })
  } finally {
    server.kill()
    await server.exited
    await ends
    await rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }
}

/** Starts a session, lets its time run from the first role that may, and ends it. Why it does not run, or nothing. */
const runs = async (send: (message: object) => Promise<Answer>, scenario: string): Promise<string | undefined> => {
  const start = await send({ do: 'start', scenario })
  if (!start.done || start.session === undefined) return start.done ? 'its start gave no session' : start.why
  const session = start.session, ask = (component: string, action: string, more: object = {}): Promise<Answer> => send({ do: 'request', session, component, action, ...more })
  try {
    // Whoever has no role yet is told the roles.
    const roles = await send({ do: 'look', session })
    if (!roles.done) return roles.why
    let lead: string | undefined
    for (const { name: role } of roles.seen as readonly { readonly name: string }[]) {
      if (!(await ask(role, 'take')).done) continue
      if ((await ask('/', 'set', { from: role, with: { session: { speed: 1 } } })).done) { lead = role; break }
      await ask(role, 'leave', { from: role })
    }
    if (lead === undefined) return 'no role lets its time run'
    let time = 0
    for (let n = 0; n <= RUNS; n++) {
      const now = await send({ do: 'look', session, from: lead, component: '/' })
      if (!now.done) return now.why
      // An engine that stands is one of these.
      if (now.faults !== undefined && now.faults.length > 0) return now.faults.map(({ component, why }) => `${component ?? ''}: ${why}`).join('\n')
      time = now.time ?? 0
      if (n < RUNS) await Bun.sleep(1000)
    }
    return time > 0 ? undefined : 'its time does not run'
  } finally { await ask('/', 'end') }
}

/** Starts them all and gives each with why it does not run, in the order of their names. */
export const startScenarios = async (folder: string, only?: readonly string[], tell: (words: string) => void = console.log): Promise<readonly Started[]> => {
  const all = only ?? await scenariosIn(folder), done: Started[] = []
  if (all.length === 0) throw new Error(`There is no scenario in ${folder}`)
  const started = (one: Started): void => { done.push(one), tell(`${one.fault === undefined ? 'runs  ' : 'STANDS'} ${one.scenario}${one.fault === undefined ? '' : `: ${one.fault}`}`) }
  await Promise.all(Array.from({ length: Math.min(SERVERS, all.length) }, (_, n) => serverOf(folder, all.filter((_, at) => at % SERVERS === n), started)))
  return done.sort((a, b) => a.scenario.localeCompare(b.scenario))
}

/** Installs a packed release's dependencies as the server does, and starts every scenario from it. Throws with the name of each that does not run. */
export const everyScenarioStarts = async (folder: string, only?: readonly string[], tell?: (words: string) => void): Promise<void> => {
  const install = Bun.spawn([process.execPath, '--no-env-file', 'install', '--frozen-lockfile', '--production'], { cwd: folder, stdout: 'inherit', stderr: 'inherit' })
  if (await install.exited !== 0) throw new Error('The dependencies of the packed release could not be installed')
  const stand = (await startScenarios(folder, only, tell)).filter(({ fault }) => fault !== undefined)
  if (stand.length > 0) throw new Error(`Of the packed release these do not run, and nothing was sent:\n${stand.map(({ scenario, fault }) => `${scenario}: ${fault}`).join('\n')}`)
}

if (import.meta.main) {
  const [folder, ...only] = process.argv.slice(2)
  if (folder === undefined) throw new Error('Usage: bun apps/leitbild/scripts/start-scenarios.ts <folder> [scenario…]')
  process.exitCode = (await startScenarios(resolve(folder), only.length > 0 ? only : undefined)).some(({ fault }) => fault !== undefined) ? 1 : 0
}
