// Measures the highest that each scenario brings the server's memory to, and writes scenarios-take.json, which the server counts with.
//   bun apps/world/src/session-server/tools/write-scenarios-take.ts [scenario ...]    named: only these are measured again, the others stay
//   bun apps/world/src/session-server/tools/write-scenarios-take.ts --together        each of the companies the file names, all of it in one server
// Each has a server of its own that began for it, is started, and runs at SPEED times the speed for MINUTES of real time (a company for its own
// minutes), while somebody in a role of it looks as a page does and requests what the role may, by chance. Nothing makes the program collect but its
// own rules: the highest that was read counts, over what was in use before the start; of a company, all that the whole server had. The program is told
// that its machine has MACHINE bytes, as the server has: on one with more it gives back later and holds more.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { REAL, one, start, temporary } from '../test/room.ts'

const FILE = join(import.meta.dir, '../scenarios-take.json'), MINUTES = 5, SPEED = 60, MACHINE = 4_000_000_000, AT_ONCE = 3
type Company = { readonly scenarios: readonly string[]; readonly minutes: number; readonly reached: number }
type File = { readonly empty: number; readonly takes: Record<string, number>; readonly together: readonly Company[] }
type Its = { readonly contains?: Readonly<Record<string, Its | null>> }
/** Every component that the file of a scenario names, by its full name. */
const pathsIn = ({ contains = {} }: Its, at = ''): string[] => Object.entries(contains).flatMap(([name, its]) => (its === null ? [] : [`${at}/${name}`, ...pathsIn(its, `${at}/${name}`)]))
/** What steers the session or its time, and what the exercise does by itself, is not requested by chance. */
const NOT_IN = /^\/(moments|guide|proposals|desk|instructor|assistant|hand|speed)/, NOT = /^(take|leave|end|keep|set|set speed|go on to|go back)$/

const measure = async (minutes: number, scenarios: readonly string[]): Promise<void> => {
  const place = await temporary(), { sessions, held, own } = await start(place.folder, { memory: 6e9 }, REAL, true, () => process.memoryUsage().rss)
  const send = (message: object) => sessions.send(one, message as never) as Promise<{ done: boolean; session?: string; why?: string; because?: string; seen?: { 'may be requested'?: readonly string[]; contains?: readonly string[] | Readonly<Record<string, unknown>> } }>
  let programs = 0, highest = 0, seed = 7, requested = 0
  const pick = <T>(of: readonly T[]): T => { seed = (seed * 1103515245 + 12345) % 2147483648; return of[seed % of.length]! }
  const answers: Record<string, number> = {}
  Bun.gc(true); await Bun.sleep(1_000); Bun.gc(true)
  const empty = process.memoryUsage().rss, open: { readonly session: string; readonly from: object; readonly may: readonly (readonly [string, string])[] }[] = []
  setInterval(() => { highest = Math.max(highest, process.memoryUsage().rss + programs) }, 50)
  for (const scenario of scenarios) {
    const paths = pathsIn(await Bun.file(join(REAL, 'scenarios', `${scenario}.json`)).json()), { session, why } = await send({ do: 'start', scenario })
    if (session === undefined) throw new Error(`${scenario} does not start: ${why}`)
    let role: string | undefined
    for (const path of ['/desk', ...paths]) if ((await send({ do: 'request', session, component: path, action: 'take' })).done) { role = path; break }
    const from = role === undefined ? {} : { from: role }
    let isFast = (await send({ do: 'request', session, ...from, component: '/', action: 'set', with: { session: { speed: SPEED } } })).done
    for (const path of paths.filter(each => each.endsWith('/speed'))) isFast ||= (await send({ do: 'request', session, ...from, component: path, action: 'set speed', with: { speed: SPEED } })).done
    if (role === undefined || !isFast) throw new Error(`${scenario}: nobody could take a role of it, or its time did not pass faster`)
    const may: [string, string][] = [], level = [...new Set(paths)].filter(path => !NOT_IN.test(path)), seen = new Set<string>()
    for (let at = 0; at < level.length && may.length < 400 && seen.size < 150; at += 1) {
      if (seen.has(level[at]!)) continue
      seen.add(level[at]!)
      const its = (await send({ do: 'look', session, ...from, component: level[at] })).seen, inside = its?.contains ?? []
      for (const action of its?.['may be requested'] ?? []) if (!NOT.test(action)) may.push([level[at]!, action])
      for (const name of (Array.isArray(inside) ? inside as string[] : Object.keys(inside)).slice(0, 12)) level.push(`${level[at]}/${name}`)
    }
    open.push({ session, from, may })
  }
  for (const until = performance.now() + minutes * 60_000; performance.now() < until; await Bun.sleep(3_000)) {
    for (const { session, from, may } of open) {
      await send({ do: 'look', session, ...from, component: '/' })
      if (may.length === 0) continue
      const [component, action] = pick(may), answer = await send({ do: 'request', session, ...from, component, action }), of = answer.done ? 'done' : answer.because ?? 'no reason told'
      requested += 1, answers[of] = (answers[of] ?? 0) + 1
    }
    programs = await held.memory() + await own.memory()
  }
  const mb = (bytes: number): number => Math.ceil(bytes / 1e6)
  console.log(JSON.stringify({ scenarios, minutes, empty: mb(empty), whole: mb(highest), over: mb(highest - empty), requested, answers }))
  process.exit(0)
}
type Measured = { readonly empty: number; readonly whole: number; readonly over: number }
const inItsOwn = async (minutes: number, scenarios: readonly string[]): Promise<Measured | undefined> => {
  const child = Bun.spawn([process.execPath, import.meta.path, '--one', String(minutes), ...scenarios], { stdout: 'pipe', stderr: 'inherit', env: { ...process.env, BUN_JSC_forceRAMSize: String(MACHINE) } }), line = (await new Response(child.stdout).text()).trim().split('\n').at(-1) ?? ''
  if (await child.exited !== 0 || !line.startsWith('{')) return undefined
  console.log(line)
  return JSON.parse(line) as Measured
}

const [first, ...rest] = process.argv.slice(2)
if (first === '--one') await measure(Number(rest[0]), rest.slice(1))
else {
  const file = await Bun.file(FILE).json() as File, all = (await readdir(join(REAL, 'scenarios'))).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort(), failed: string[] = []
  let { empty, together } = file
  if (first === '--together') together = await Promise.all(together.map(async company => { const is = await inItsOwn(company.minutes, company.scenarios); if (is === undefined) failed.push(company.scenarios.join(' + ')); return is === undefined ? company : { ...company, reached: is.whole } }))
  else {
    const waits = first === undefined ? [...all] : [first, ...rest]
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let scenario = waits.shift(); scenario !== undefined; scenario = waits.shift()) { const is = await inItsOwn(MINUTES, [scenario]); if (is === undefined) failed.push(scenario); else file.takes[scenario] = is.over, empty = Math.max(empty, is.empty) }
    }))
  }
  const takes = Object.fromEntries(Object.entries(file.takes).filter(([name]) => all.includes(name)).sort(([a], [b]) => (a < b ? -1 : 1)))
  await Bun.write(FILE, `${JSON.stringify({ ...file, empty, takes, together }, null, 2)}\n`)
  if (failed.length > 0) { console.error(`not measured: ${failed.join(', ')}`); process.exit(1) }
}
