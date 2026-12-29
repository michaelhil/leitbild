// The programs that the code of engines starts by itself: so many at once over the whole server, counted, and none left behind.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Engine, readOf } from '@leitbild/scenario'
import { OWN_PROGRAMS } from '../../engines/own-programs.ts'
import { type InWorker, type Reads, codeInWorker } from '../in-worker.ts'
import { SERVER_LIMITS } from '../limits.ts'
import { type OwnProgramsHere, ownProgramsIn } from '../own-programs.ts'
import { REAL, temporary } from './room.ts'

let place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await place.clean() })

const LIMITS = { ownPrograms: 1, ownProgramKeepsPlace: 10, ownProgramBytes: 100 }
test('one is at work at a time: whoever comes meanwhile has a place, the first that waits is the next, and a place that nobody asks for again is given up', () => {
  let time = 0
  const all = ownProgramsIn(LIMITS, () => time), [a, b, c, d] = [all.forOne(), all.forOne(), all.forOne(), all.forOne()]
  expect([a.turn(), b.turn(), c.turn(), b.turn()]).toEqual([0, 1, 2, 1])
  a.over()
  // It is free, and kept for the first that waits: another does not push in.
  expect([d.turn(), c.turn(), b.turn()]).toEqual([3, 2, 0])
  b.over(); time = 9
  expect(d.turn()).toBe(2)
  // The one before it did not ask again for ten seconds.
  time = 10
  expect(d.turn()).toBe(0)
  d.over()
  expect(c.turn()).toBe(0)
  c.gone()
  expect(a.turn()).toBe(0)
})

test('where two may be at work, the third waits', () => {
  const all = ownProgramsIn({ ...LIMITS, ownPrograms: 2 }, () => 0), [a, b, c] = [all.forOne(), all.forOne(), all.forOne()]
  expect([a.turn(), b.turn(), c.turn()]).toEqual([0, 0, 1])
  a.over()
  expect(c.turn()).toBe(0)
})

test('one that is gone gives its place up, and the program of its turn is ended; so is every one when the server ends', () => {
  const ended: number[] = [], all = ownProgramsIn(LIMITS, () => 0, id => ended.push(id)), [a, b, c] = [all.forOne(), all.forOne(), all.forOne()]
  a.turn(), b.turn(), c.turn()
  a.began(11); a.began(12); b.gone(); a.gone()
  expect(ended).toEqual([12])
  expect(c.turn()).toBe(0)
  c.began(13); c.over(); c.gone()
  // Its turn was over: that number may be of another program by now.
  expect(ended).toEqual([12])
  // What is told of one that has no turn is ended at once.
  a.began(14); c.turn(); c.began(15); all.end()
  expect(ended).toEqual([12, 14, 15])
})

test('each counts from the start of its turn with what is set, and with what the system says where that is more', async () => {
  let has = 40
  const all = ownProgramsIn(LIMITS, () => 0, () => {}, async ids => new Map(ids.map(id => [id, has]))), one = all.forOne()
  expect(await all.memory()).toBe(0)
  one.turn(); expect(await all.memory()).toBe(100)
  one.began(7); expect(await all.memory()).toBe(100)
  has = 160; expect(await all.memory()).toBe(160)
  one.over(); expect(await all.memory()).toBe(0)
})

/** An engine that starts a program in its turn, says its number, and holds its worker up where it is told to. */
const STARTS = `import { inTurn } from ${JSON.stringify(pathToFileURL(join(REAL, 'engines/own-programs.ts')).href)}
let program
export const engine = () => ({
  compute: async (to, read) => inTurn(read, place => ({ done: false, why: 'it is number ' + place }), async began => {
    program = Bun.spawn([process.execPath, '-e', 'setInterval(() => {}, 1000)'], { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' })
    began(program.pid)
    if (to === 1) while (true) {}
    if (to === 2) await new Promise(() => {})
    program.kill('SIGKILL'); await program.exited
    return { variables: {} }
  }),
})`
const read = () => readOf('/it', { '/it': { parameters: {}, variables: {} } }, {})
/** How a program stands: "ended", or what the system says of it. Linux keeps the number of one that has ended until whoever started it takes its end
 *  (state Z), and a worker that was stopped takes none: such an entry runs nothing and holds no memory, and a signal still finds it. */
const stateOf = (id: number): string => {
  try { process.kill(id, 0) } catch { return 'ended' }
  if (process.platform !== 'linux') return 'there'
  try {
    // The name of the program stands before it in brackets, and may have brackets itself.
    const says = readFileSync(`/proc/${id}/stat`, 'utf8'), state = says.slice(says.lastIndexOf(')') + 2)[0]!
    if (state !== 'Z') return `there, in state ${state}`
    console.log(`the program ${id} has ended, and stands as a dead entry: nobody took its end`)
    return 'ended'
  } catch { return 'ended' }
}
/** The same, once it has ended or two seconds have passed. */
const stateAfter = async (id: number): Promise<string> => { for (let i = 0; i < 200; i += 1) { const state = stateOf(id); if (state === 'ended') return state; await Bun.sleep(10) } return stateOf(id) }
/** The code as the server starts it, and the numbers of the programs that were told. */
const started = async (own: OwnProgramsHere, has: number): Promise<{ readonly code: InWorker; readonly told: number[] }> => {
  await place.write('starts.ts', STARTS)
  const told: number[] = []
  const asking = (): Reads => {
    const its = own.forOne(), hears = { ...its, began: (id: number) => { told.push(id); its.began(id) } }
    return Object.assign((now: ReturnType<typeof read>) => Object.assign(now, { [OWN_PROGRAMS]: hears }), { gone: its.gone })
  }
  return { code: codeInWorker(pathToFileURL(join(place.folder, 'starts.ts')).href, has, asking), told }
}

test('a worker that is stopped because it was held up leaves no program, and the next has its turn', async () => {
  const own = ownProgramsIn(LIMITS, () => 0), { code, told } = await started(own, 3)
  const held = await code.anew()(read()) as Engine, other = await code.anew()(read()) as Engine
  const hangs = (async () => held.compute(1, read()))().then(() => 'done', (failure: Error) => failure.message)
  while (told.length === 0) await Bun.sleep(5)
  expect(stateOf(told[0]!)).toStartWith('there')
  expect(await other.compute(3, read())).toMatchObject({ done: false, why: 'it is number 1' })
  expect(await hangs).toContain('its worker was stopped')
  expect(await stateAfter(told[0]!)).toBe('ended')
  expect(await other.compute(3, read())).toEqual({ variables: {} })
  expect(await stateAfter(told[1]!)).toBe('ended')
  await other.end!()
}, 20_000)

test('a session that ends while a program works leaves none', async () => {
  const own = ownProgramsIn(LIMITS, () => 0), { code, told } = await started(own, 10), engine = await code.anew()(read()) as Engine
  const works = (async () => engine.compute(2, read()))().then(() => 'done', () => 'over')
  while (told.length === 0) await Bun.sleep(5)
  await engine.end!()
  expect(await works).toBe('over')
  expect(await stateAfter(told[0]!)).toBe('ended')
  expect(await own.memory()).toBe(0)
}, 20_000)

test('a server lets one plan be worked out at a time, and keeps a place for longer than the panel waits', async () => {
  const { AGAIN } = await import('../../engines/planning/turn.ts')
  expect(SERVER_LIMITS.ownPrograms).toBe(1)
  expect(SERVER_LIMITS.ownProgramKeepsPlace).toBeGreaterThan(2 * AGAIN)
})
