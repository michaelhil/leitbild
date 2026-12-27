// What the server holds and how fast it answers, measured by hand and never in a check: bun apps/world/src/session-server/test/measure.ts [port]
// The program runs beside this one, but for the slow engine, which is a stand-in and runs here.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Answer, Done, Line } from '@leitbild/scenario'
import { freePort, program } from './program.ts'
import { type Running, one, proofOf, start, temporary, two } from './room.ts'

const port = process.argv[2] === undefined ? await freePort() : Number(process.argv[2]), ms = (x: number): string => `${x.toFixed(1)} ms`
const spread = (all: number[]): string => { const sorted = all.sort((a, b) => a - b), at = (part: number): string => ms(sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))]!)
  return `median ${at(0.5)}, 99 of 100 below ${at(0.99)}, worst ${at(1)} (${sorted.length})` }
const timed = async (does: () => Promise<unknown>): Promise<number> => { const began = performance.now(); await does(); return performance.now() - began }
/** In use, and set aside for it, in MB; and the seconds of a processor it has used. */
const uses = async (id: number): Promise<{ readonly words: string; readonly cpu: number }> => {
  const said = process.platform === 'win32' ? await Bun.$`powershell -NoProfile -Command ${`$p = Get-Process -Id ${id}; "$($p.WorkingSet64) $($p.PrivateMemorySize64) $($p.CPU)"`}`.text()
    : await Bun.$`ps -o rss=,vsz=,cputimes= -p ${id}`.text().then(text => text.trim().split(/\s+/).map((x, i) => (i < 2 ? Number(x) * 1024 : Number(x))).join(' '))
  const [used, own, cpu] = said.replaceAll(',', '.').trim().split(/\s+/).map(Number)
  return { words: `${Math.round(used! / 1e6)} MB in use, ${Math.round(own! / 1e6)} MB set aside`, cpu: cpu! }
}
const looksFor = async (seconds: number, look: () => Promise<Answer>): Promise<number[]> => {
  const all: number[] = []
  for (const until = performance.now() + seconds * 1000; performance.now() < until; await Bun.sleep(40)) all.push(await timed(async () => { const answer = await look(); if (!answer.done) throw new Error(answer.why) }))
  return all
}

const place = await temporary()
type Program = Awaited<ReturnType<typeof program>>
const ferries = async (runs: Program, many: number, speed: number): Promise<string[]> => {
  const names: string[] = [], took: number[] = []
  for (let i = 0; i < many; i += 1) {
    const agent = { name: `one ${i % 10}`, sort: 'person' } as const
    let session = ''
    took.push(await timed(async () => { session = (await runs.send(agent, { do: 'start', scenario: 'horten-moss-ferry' }) as Done).session! }))
    await runs.send(agent, { do: 'request', session, component: '/desk', action: 'take' })
    await runs.send(agent, { do: 'request', session, component: '/', action: 'set', from: '/desk', with: { session: { speed } } })
    const socket = new WebSocket(`ws://127.0.0.1:${port}/messages`, { headers: { authorization: await proofOf(agent) } } as never)
    socket.onopen = () => socket.send(JSON.stringify({ do: 'look', session, from: '/desk', component: '/ferry', open: true }))
    names.push(session)
  }
  console.log(`  a start: ${spread(took)}`)
  return names
}
try {
  console.log('The start, all definitions')
  for (let i = 0; i < 4; i += 1) { let runs!: Program; const took = await timed(async () => { runs = await program(join(place.folder, 'start'), port) }); console.log(`  ready after ${ms(took)}, ${(await uses(runs.id)).words}`); await runs.stop() }

  for (const speed of [1, 60]) {
    console.log(`50 ferries at once at speed ${speed}, each with a look open; 75 real seconds`)
    const runs = await program(join(place.folder, `ferries ${speed}`), port), names = await ferries(runs, 50, speed), before = await uses(runs.id), began = performance.now()
    const of = (i: number) => (): Promise<Answer> => runs.send({ name: `one ${i % 10}`, sort: 'person' }, { do: 'look', session: names[i]!, from: '/desk', component: '/ferry' })
    let i = 0
    console.log(`  a look: ${spread(await looksFor(75, () => of(i = (i + 7) % 50)()))}`)
    const after = await uses(runs.id), last = await of(0)() as Done
    console.log(`  ${after.words}; ${((after.cpu - before.cpu) / (performance.now() - began) * 1e5).toFixed(0)} % of one processor; the first ferry is at time ${last.time}`)
    console.log(`  all rest and the program ends: ${ms(await timed(() => runs.stop()))}`)
    if ((await runs.words()).includes('could not') || (await runs.words()).includes('failed')) console.log(await runs.words())
  }

  console.log('A session with 99,000 lines of a log')
  const folder = join(place.folder, 'lines'), lines = Array.from({ length: 99_000 }, (_, i): Line => ({ n: i + 1, time: i / 100, component: '/ferry', variables: { speed: i % 27, heading: i % 360 } }))
  await mkdir(join(folder, 'data', 'definitions', 'session'), { recursive: true })
  await Bun.write(join(folder, 'data', 'definitions', 'session', 'long#1.json'), JSON.stringify({ form: 'definition/1', name: 'session/long#1', means: 'Long.', of: 'horten-moss-ferry#1', kept: true,
    session: { time: 990, speed: 60, 'started by': 'person one' }, contains: { log: { written: lines, parameters: { back: 604800 } }, desk: { role: { 'taken by': ['person one'] } } } }))
  const runs = await program(folder, port), empty = await uses(runs.id), look = (): Promise<Answer> => runs.send(one, { do: 'look', session: 'long', from: '/desk', component: '/log' })
  console.log(`  it goes on: ${ms(await timed(async () => { const answer = await look(); if (!answer.done) throw new Error(answer.why) }))}; before ${empty.words}, then ${(await uses(runs.id)).words}`)
  console.log(`  a look at the log, 75 seconds: ${spread(await looksFor(75, look))}; ${(await uses(runs.id)).words}`)
  console.log(`  it rests and the program ends: ${ms(await timed(() => runs.stop()))}`)

  for (const [scenario, holds] of [['try/slow room', false], ['try/slow room', true], ['try/apart room', true]] as const) {
    const how = holds ? scenario === 'try/slow room' ? 'works here' : 'works in a worker of its own' : 'waits'
    console.log(`An engine that ${how} for 2 seconds each time it computes; 20 real seconds`)
    const running: Running = await start(join(place.folder, how), {}, undefined, true), ask = (session: string, component: string, action: string, more = {}): Promise<Answer> => running.send(one, { do: 'request', session, component, action, ...more })
    const session = (await running.send(one, { do: 'start', scenario }) as Done).session!, other = (await running.send(two, { do: 'start', scenario: 'try/engine room' }) as Done).session!
    await ask(session, '/desk', 'take'); await ask(session, '/slow', 'set', { from: '/desk', with: { parameters: { seconds: 2, holds } } }); await running.send(two, { do: 'request', session: other, component: '/desk', action: 'take' })
    const at = async (): Promise<number[]> => (await Promise.all([running.send(one, { do: 'look', session, from: '/desk', component: '/count' }), running.send(two, { do: 'look', session: other, from: '/desk', component: '/count' })])).map(answer => (answer as Done).time!)
    const from = await at(), began = performance.now()
    const [own, others] = await Promise.all([looksFor(20, () => running.send(one, { do: 'look', session, from: '/desk', component: '/count' })), looksFor(20, () => running.send(two, { do: 'look', session: other, from: '/desk', component: '/count' }))])
    const to = await at(), real = (performance.now() - began) / 1000
    console.log(`  a look in its session: ${spread(own)}\n  a look in another session: ${spread(others)}`)
    console.log(`  in ${real.toFixed(1)} real seconds its session went on ${(to[0]! - from[0]!).toFixed(1)} s, with the fast engine beside it, and the other ${(to[1]! - from[1]!).toFixed(1)} s`)
    if (running.told.length > 0) console.log(`  told: ${running.told.length} times, first: ${running.told[0]}`)
    await running.close()
  }
} finally { await place.clean() }
process.exit(0)
