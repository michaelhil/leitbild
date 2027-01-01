// An engine whose work another program does (32): it is started for that engine alone, counted, and ended with it. The program here is
// this Bun under another name, with a few lines of its own to run.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { copyFile, link, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Answer, Definition, Done, Named, Refused } from '@leitbild/scenario'
import { inList, inStatus, programsIn } from '../programs.ts'
import { type Running, one, start, temporary } from './room.ts'

const RUN = process.platform === 'win32' ? 'run.exe' : 'run', LIST = 'try/adder-1/edition.json'
/** It adds, and says the sum and its own number. */
const LINES = `let sum = Number(process.argv[2] ?? 0), rest = ''
if (process.argv.includes('stays')) setInterval(() => {}, 1000)
for await (const bytes of process.stdin) {
  const lines = (rest + new TextDecoder().decode(bytes)).split('\\n')
  rest = lines.pop()
  for (const line of lines) {
    const [does, much] = line.split(' ')
    if (does === 'add' || does === 'thrice') { sum += Number(much) * (does === 'add' ? 1 : 3); process.stdout.write(sum + ' ' + process.pid + '\\n') }
    if (does === 'bye') await Bun.write('bye.txt', 'at ' + sum)
    // It ends once its words are on their way: what a program still has to itself when it ends nobody can read.
    if (does === 'fall') { process.stderr.write('it goes on\\n'.repeat(20000) + 'made in /home/somebody/work\\n' + 'x'.repeat(9000) + '\\n', () => process.exit(3)); await new Promise(() => {}) }
    if (does === 'private') process.stdout.write('/home/somebody/work\\n')
  }
}`
/** It is told whole tenths: how real time is cut into steps differs in the last bit from one second to the next. */
const ENGINE = `const text = new TextEncoder(), words = new TextDecoder()
export const engine = async read => {
  if (read.component(read.engine).parameters.which === 'none') return { done: false, why: 'The program "' + read.program.file + '" has no build for this server.' }
  const own = read.component(read.engine), program = await read.program(own.parameters.which, ['lines.ts', String(own.variables.carried ?? 0)])
  if (program.file !== read.program.file) throw new Error('it has two names')
  let rest = ''
  const early = own.parameters.reads === 'early' && program.next()
  let hasRead = false
  const says = async line => {
    await program.send(text.encode(line + '\\n'))
    while (!rest.includes('\\n')) {
      const bytes = await (early && !hasRead ? early : program.next())
      hasRead = true
      if (bytes === undefined) throw new Error('it is gone')
      rest += words.decode(bytes)
    }
    if (line.startsWith('private')) {
      const words = rest.trim()
      rest = ''
      if (own.parameters.reads === 'gives it') return { sum: words }
      throw new Error('no sum: ' + words)
    }
    const [sum, id] = rest.slice(0, rest.indexOf('\\n')).split(' ').map(Number)
    rest = rest.slice(rest.indexOf('\\n') + 1)
    return { sum, id }
  }
  return {
    compute: async (to, now) => (to === now.computedTo ? {} : { variables: { [now.engine]: { ...await says((now.component(now.engine).parameters.says) + ' ' + Math.round((to - now.computedTo) * 10) / 10), carried: null } } }),
    carries: async () => ({ [read.engine]: { carried: (await says('add 0')).sum } }),
    end: () => program.send(text.encode('bye\\n')),
  }
}`
/** It starts no program: it reads the files its parameter names, with a "," between, and says what each came to. */
const READER = `export const engine = async read => {
  const said = [], names = read.component(read.engine).parameters.which
  for (const name of names.split(',')) said.push(await read.program.read(name).then(bytes => new TextDecoder().decode(bytes), failure => failure.message))
  if (names === 'throws') await read.program.read(names)
  return { compute: (to, now) => ({ variables: { [now.engine]: { said } } }) }
}`
const sha256 = async (path: string): Promise<string> => new Bun.CryptoHasher('sha256').update(await Bun.file(path).bytes()).digest('hex')

let place: Awaited<ReturnType<typeof temporary>>, running: Running | undefined, programs: string, checksum: string
/** The list says the files as they are now. */
const listed = async (): Promise<string> => {
  const files = Object.fromEntries(await Promise.all([RUN, 'lines.ts'].map(async name => [name, await sha256(join(programs, 'try/adder-1', name))])))
  await place.write(`programs/${LIST}`, JSON.stringify({ files }))
  return `sha256:${await sha256(join(programs, LIST))}`
}
beforeEach(async () => {
  place = await temporary(), programs = join(place.folder, 'programs')
  await place.write('programs/try/adder-1/lines.ts', LINES)
  await link(process.execPath, join(programs, 'try/adder-1', RUN)).catch(() => copyFile(process.execPath, join(programs, 'try/adder-1', RUN)))
  checksum = await listed()
  await place.write('engines/adder/engine.ts', ENGINE)
  await place.write('engines/adder apart/engine.ts', ENGINE)
  await place.write('engines/adder apart/in-a-worker.md', 'So that it is tried there too.')
})
afterEach(async () => { await running?.close(); running?.held.end(); running = undefined; await Bun.sleep(50); await place.clean() })

const define = async (code: string, program: object = { file: LIST, checksum, list: true }, more: { readonly which?: string; readonly reads?: string } = {}): Promise<void> => {
  const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'm', ...more })
  const all = [
    definition('try/adder', { engine: { code, moves: [], program },
      parameters: { which: { is: RUN, means: 'the file to run' }, says: { is: 'add', means: 'what it is told' }, reads: { is: 'late', means: 'whether it reads before it sends' } },
      variables: { sum: { is: 0, means: 'the sum' }, id: { is: 0, means: 'the number of its process' }, carried: { sort: 'number', for: ['engine'], means: 'the sum it goes on from' } } }),
    definition('try/two adders', { session: { 'when left': { it: 'rests', after: 2 } }, contains: { a: { of: 'try/adder', parameters: { ...more } }, b: { of: 'try/adder' }, count: { of: 'try/count' }, desk: { of: 'try/desk' } } }),
  ]
  for (const each of all) await place.write(`said/${each.name}.json`, JSON.stringify(each))
}
/** A session with a reader of these files, and what it said of each; or why it stands. `more`: what the list says besides. */
const readBy = async (code: string, names: readonly string[], { more = {}, program = {}, folder = programs, limits = {} }: { readonly more?: Named<string>; readonly program?: object; readonly folder?: string; readonly limits?: object } = {}): Promise<readonly string[] | string | undefined> => {
  await running?.close()
  await place.write('engines/reader/engine.ts', READER)
  await place.write('engines/reader apart/engine.ts', READER)
  await place.write('engines/reader apart/in-a-worker.md', 'So that it is tried there too.')
  const at = join(programs, 'try/reader-1/edition.json'), list = 'try/reader-1/edition.json'
  const words = JSON.stringify(['It is shut.']), hash = (text: string): string => new Bun.CryptoHasher('sha256').update(text).digest('hex')
  await place.write('programs/try/reader-1/refusals.json', words)
  await place.write('programs/try/reader-1/names/graph.json', '{}')
  await place.write('programs/try/reader-1/changed.json', 'after')
  await place.write('programs/try/reader-1/gone.json', 'gone')
  await place.write('programs/try/reader-1/unsaid.json', 'nobody says it')
  await place.write('programs/try/other.json', words)
  await place.write(`programs/${list}`, JSON.stringify({ files: { 'refusals.json': hash(words), 'names/graph.json': hash('{}'), 'changed.json': hash('after'), 'gone.json': hash('gone'), ...more } }))
  const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'm', ...more })
  for (const each of [definition('try/reader', { engine: { code, moves: [], program: { file: list, checksum: `sha256:${await sha256(at)}`, list: true, ...program } }, parameters: { which: { is: names.join(','), means: 'the files it reads' } },
    variables: { said: { sort: ['text'], means: 'what each came to' } } }), definition('try/one reader', { contains: { a: { of: 'try/reader' }, desk: { of: 'try/desk' } } })]) await place.write(`said/${each.name}.json`, JSON.stringify(each))
  running = await start(place.folder, limits, undefined, false, undefined, folder)
  const { session, why } = await running.send(one, { do: 'start', scenario: 'try/one reader' }) as Done & Partial<Refused>
  if (session === undefined) return why
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  const { seen } = await running.send(one, { do: 'look', session: session!, from: '/desk', component: '/a' }) as unknown as { seen: { variables: { said?: string[] }; engine: { stands?: { why: string } } } }
  return seen.engine.stands?.why ?? seen.variables.said
}
type Adder = { readonly variables: { readonly sum: number; readonly id: number }; readonly engine: { readonly stands?: { readonly why: string } } }
/** `engineHas`: so long that no load on the machine makes an engine stand; where the limit itself is looked at a test says less. */
const begun = async (folder: string | undefined = programs, engineHas = 25) => {
  running = await start(place.folder, { engineHas }, undefined, false, undefined, folder)
  const { session } = await running.send(one, { do: 'start', scenario: 'try/two adders' }) as Done
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  return {
    session: session!, look: async (component: string) => (await running!.send(one, { do: 'look', session: session!, from: '/desk', component }) as unknown as { seen: Adder }).seen,
    request: (component: string, action: string, sent: Named<unknown> = {}): Promise<Answer> => running!.send(one, { do: 'request', session: session!, from: '/desk', component, action, with: sent as never }),
  }
}
const isThere = (id: number): boolean => { try { process.kill(id, 0); return true } catch { return false } }

test.each(['adder', 'adder apart'])('with the code "%s" each engine has a program of its own, which ends at rest, is started again from what was carried, and ends at the end', async code => {
  await define(code)
  const { session, look, request } = await begun()
  await running!.pass(1)
  const [a, b] = [await look('/a'), await look('/b')]
  expect(a.engine.stands).toBeUndefined()
  expect(a.variables.sum).toBeCloseTo(1)
  expect(new Set([a.variables.id, b.variables.id, process.pid]).size).toBe(3)
  expect([a, b].map(each => isThere(each.variables.id))).toEqual([true, true])
  expect(await running!.held.memory()).toBeGreaterThan(10e6)

  await running!.pass(3)
  expect(await running!.send(one, { do: 'look' })).toMatchObject({ seen: [{ is: 'resting' }] })
  expect([a, b].map(each => isThere(each.variables.id))).toEqual([false, false])
  expect(await running!.held.memory()).toBe(0)
  const rested = (await running!.definitions.read(`session/${session}`))!.contains!.a!.variables as { carried: number }
  expect(rested.carried).toBeGreaterThan(1.9)
  expect(await Bun.file(join(programs, 'try/adder-1/bye.txt')).text()).toBe(`at ${rested.carried}`)

  await look('/a')
  await running!.pass(1)
  const again = await look('/a')
  expect(again.variables.sum).toBeCloseTo(rested.carried + 1)
  expect(again.variables.id).not.toBe(a.variables.id)
  expect(await request('/', 'end')).toMatchObject({ done: true })
  expect(isThere(again.variables.id)).toBe(false)
}, 30_000)

test.each(['adder', 'adder apart'])('with the code "%s" a session that is set back ends its programs, and starts others from what they held at that minute; it rests and goes on after that', async code => {
  await define(code)
  const { session, look, request } = await begun(), back = { of: `session/${session}/time 60` }
  const inOne = (name: string) => async (): Promise<Adder['variables']> => { const { engine, variables } = await look(name); expect(engine.stands).toBeUndefined(); return variables }
  const [a, b] = [inOne('/a'), inOne('/b')], ids = async (): Promise<number[]> => [(await a()).id, (await b()).id], there = (all: number[]): boolean[] => all.map(isThere)
  /** The session runs on for as long as this look is open. */
  const open = async () => { const socket = await running!.socket(one); socket.send({ do: 'look', session, from: '/desk', component: '/', open: true }); await socket.next(); return socket }
  let socket = await open()
  await running!.pass(59)
  while (await running!.definitions.read(back.of) === undefined) await running!.pass(0.1)
  const then = [await a(), await b()], first = await ids()
  expect(then[0]!.sum).toBeCloseTo(60, 0)
  // What each holds goes on, and is another from here: one is told to add three times as much.
  await request('/a', 'set', { parameters: { says: 'thrice' } })
  await running!.pass(10)
  expect((await a()).sum).toBeGreaterThan(85)
  expect(await ids()).toEqual(first)

  // Only tried: those that ran go on, and none is left of those that were started for it.
  const before = await a()
  expect(await running!.send(one, { do: 'request', session, from: '/desk', component: '/', action: 'set', with: back, tried: true })).toMatchObject({ done: true, told: expect.stringContaining('It would go back to') })
  expect([await a(), there(first)]).toEqual([before, [true, true]])
  const two = await running!.held.memory()
  await running!.pass(1)
  expect([(await a()).sum, await ids()]).toEqual([expect.closeTo(before.sum + 3), first])

  expect(await request('/', 'set', back)).toMatchObject({ done: true, now: { session: { time: expect.closeTo(60, 0) } } })
  expect(there(first)).toEqual([false, false])
  // What is told is what was told then, to the bit. That the run after it is the one there was is promised by nobody: only that two
  // starts from the same carried state are equal, which is looked at below.
  expect([await a(), await b()]).toEqual(then)
  await running!.pass(1)
  const second = await ids(), sums = [(await a()).sum, (await b()).sum]
  expect(sums[0]!).toBeGreaterThan(then[0]!.sum)
  expect([there(second), new Set([...first, ...second]).size]).toEqual([[true, true], 4])
  expect(Math.abs(await running!.held.memory() - two)).toBeLessThan(two / 2)

  // It rests, goes on from where it was, and can be set back once more.
  await socket.close()
  await running!.pass(4)
  expect([await running!.send(one, { do: 'look' }), there(second), await running!.held.memory()]).toMatchObject([{ seen: [{ is: 'resting' }] }, [false, false], 0])
  const rested = (await running!.definitions.read(`session/${session}`))!.contains!.a!.variables as { carried: number }
  expect(rested.carried).toBeGreaterThan(sums[0]!)
  socket = await open()
  await running!.pass(1)
  const third = await ids()
  expect((await a()).sum).toBeGreaterThan(rested.carried)
  expect(await request('/', 'set', back)).toMatchObject({ done: true })
  expect([await a(), await b()]).toEqual(then)
  await running!.pass(1)
  // The second start from what was carried at that minute, equal to the first to the bit.
  expect([[(await a()).sum, (await b()).sum], there(third), there(await ids())]).toEqual([sums, [false, false], [true, true]])
  await socket.close()
}, 60_000)

test.each(['adder', 'adder apart'])('with the code "%s" an engine that has none to run on this server says so with the name in its definition', async code => {
  await define(code, undefined, { which: 'none' })
  const { look } = await begun()
  await running!.pass(1)
  expect([(await look('/a')).engine.stands?.why, (await look('/b')).engine.stands]).toEqual([`The program "${LIST}" has no build for this server.`, undefined])
}, 30_000)

test('one that reads before it sends does its work here, and in a worker waits until its time is over: nothing else runs there while it waits', async () => {
  await define('adder', undefined, { reads: 'early' })
  const here = await begun()
  await running!.pass(1)
  expect((await here.look('/a')).engine.stands).toBeUndefined()
  await running!.close()
  await define('adder apart', undefined, { reads: 'early' })
  const apart = await begun(undefined, 5)
  await running!.pass(1)
  expect((await apart.look('/a')).engine.stands?.why).toBe('Its program did not answer within 5 seconds, the most it has here.')
}, 30_000)

test('where the program is not there, or not the one that is named, nothing starts, in its words; in a session that goes on the engine stands and says so, and the rest goes on', async () => {
  const why = async (folder?: string): Promise<string> => {
    await running?.close()
    running = await start(place.folder, {}, undefined, false, undefined, folder ?? programs)
    const { done, why } = await running.send(one, { do: 'start', scenario: 'try/two adders' }) as Refused
    expect([done, await running.held.memory()]).toEqual([false, 0])
    return why
  }
  await define('adder')
  expect(await why(join(place.folder, 'nowhere'))).toBe(`This server has no program "${LIST}".`)
  await define('adder apart')
  expect(await why(join(place.folder, 'nowhere'))).toBe(`This server has no program "${LIST}".`)
  await define('adder', { file: '../said/try/adder.json', checksum })
  expect(await why()).toBe('This server has no program "../said/try/adder.json".')
  await define('adder', { file: LIST, checksum: 'sha256:77ab03', list: true })
  expect(await why()).toBe(`The program "${LIST}" on this server is not the one the definition names: it has the checksum ${checksum}, and sha256:77ab03 is named.`)
  await define('adder')
  const was = await sha256(join(programs, 'try/adder-1/lines.ts'))
  await place.write('programs/try/adder-1/lines.ts', `${LINES}\n`)
  expect(await why()).toBe(`The program "try/adder-1/lines.ts" on this server is not the one the definition names: it has the checksum sha256:${await sha256(join(programs, 'try/adder-1/lines.ts'))}, and sha256:${was} is named.`)
  for (const code of ['adder', 'adder apart']) {
    await running!.close()
    checksum = await listed()
    await define(code)
    const { session } = await begun()
    await running!.close()
    running = await start(place.folder, {}, undefined, false, undefined, join(place.folder, 'nowhere'))
    const seen = async (component: string) => (await running!.send(one, { do: 'look', session, from: '/desk', component }) as unknown as { seen: Adder & { variables: { counted: number } } }).seen
    await seen('/a')
    await running.pass(1)
    expect([(await seen('/a')).engine.stands?.why, await running.held.memory()]).toEqual([`This server has no program "${LIST}".`, 0])
    expect((await seen('/count')).variables.counted).toBeCloseTo(1)
  }
}, 30_000)

/** A program that says much and then these words, and ends once they are on their way. `leaves`: it leaves another behind, which has the same way to say its faults. */
const sayer = async () => {
  await place.write('programs/try/says.ts', `const [, , how, words] = process.argv
if (how === 'leaves') console.error('it is ' + Bun.spawn([process.execPath, '-e', 'setTimeout(() => {}, 8000)'], { stdin: 'ignore', stdout: 'ignore', stderr: 'inherit' }).pid)
process.stderr.write('y'.repeat(30000) + '\\n' + words + '\\n', () => process.exit(4))`)
  const told: string[] = [], held = programsIn(programs, words => void told.push(words), { programFileBytes: 0, programStartingBytes: 0 })
  return { told, says: (...sent: string[]) => held.start({ file: LIST, checksum, list: true }, RUN, ['../says.ts', ...sent]) }
}
test('what a program said last is told whole, though nobody read it before the program was gone', async () => {
  const { told, says } = await sayer(), runs = await says('ends', 'the last of it')
  // This server does nothing else meanwhile, and so reads nothing.
  for (const until = performance.now() + 1500; performance.now() < until;) { /* it works */ }
  expect(await runs.ended).toBe('with exit code 4')
  expect(told).toEqual([`the program "${LIST}" ended with exit code 4, and said last: ${'y'.repeat(500)} | the last of it`])
}, 30_000)
// Windows closes the way with the program, whoever else has it.
test.skipIf(process.platform === 'win32')('where another process holds the way open on which a program says its faults, it is told how it ended and what was read by then', async () => {
  const { told, says } = await sayer()
  expect(await (await says('leaves', 'and more')).ended).toBe('with exit code 4')
  expect(told).toEqual([expect.stringMatching(/ ended with exit code 4, and said last, as far as it could be read: it is \d+ \| y{500} \| and more$/)])
  // The other process still runs: the line did not wait for it. Ending one that is gone would fail here.
  process.kill(Number(/it is (\d+)/.exec(told[0]!)![1]), 'SIGKILL')
}, 30_000)

/** Neither a look at the whole nor anything that is written of the session holds what its program said. */
const nowhereSaid = async (): Promise<void> => {
  const { seen: [{ name }] } = await running!.send(one, { do: 'look' }) as unknown as { seen: [{ name: string }] }
  expect(JSON.stringify([await running!.send(one, { do: 'look', session: name, from: '/desk', component: '/' }), await running!.send(one, { do: 'look', session: name, from: '/desk', component: '/a' })])).not.toContain('somebody')
  await running!.sessions.stop()
  const written = await Promise.all([...new Bun.Glob('**/*').scanSync({ cwd: join(place.folder, 'data'), absolute: true })].map(path => Bun.file(path).text()))
  expect(written.some(text => text.includes('"stands"'))).toBe(true)
  expect(written.join('')).not.toContain('somebody')
}

test.each(['adder', 'adder apart'])('with the code "%s" one that ends by itself makes its engine stand, which says how it ended and not what it said', async code => {
  await define(code)
  const { look, request } = await begun()
  await running!.pass(1)
  const [a, b] = [await look('/a'), await look('/b')]
  await request('/a', 'set', { parameters: { says: 'fall' } })
  await running!.pass(1)
  expect((await look('/a')).engine.stands?.why).toBe('Its program ended by itself, with exit code 3.')
  // What it said of it is in the log of the server, the last few lines and no more, and nowhere else.
  const log = running!.told.filter(words => words.startsWith(`the program "${LIST}" ended`))
  expect(log).toEqual([`the program "${LIST}" ended with exit code 3, and said last: it goes on | it goes on | it goes on | made in /home/somebody/work | ${'x'.repeat(500)}`])
  expect((await look('/b')).engine.stands).toBeUndefined()
  process.kill(b.variables.id, 'SIGKILL')
  while (isThere(b.variables.id)) await Bun.sleep(10)
  await running!.pass(1)
  // Windows knows no signal.
  expect((await look('/b')).engine.stands?.why).toMatch(process.platform === 'win32' ? /^Its program ended by itself, with exit code \d+\.$/ : /^Its program ended by itself, by the signal SIGKILL\.$/)
  await nowhereSaid()
}, 30_000)

test.each(['adder', 'adder apart'])('with the code "%s" one that says nothing makes its engine stand, and is gone', async code => {
  await define(code)
  const { look, request } = await begun()
  await running!.pass(1)
  const b = await look('/b')
  // It never answers, however long it is waited for.
  await request('/b', 'set', { parameters: { says: 'nothing' } })
  running!.giveUpAfter(1)
  await running!.pass(1)
  expect((await look('/b')).engine.stands?.why).toBe('Its program did not answer within 25 seconds, the most it has here.')
  expect(isThere(b.variables.id)).toBe(false)
}, 30_000)

test.each(['adder', 'adder apart'])('with the code "%s" what a program says is told to no agent, neither where its engine throws it nor where it does not fit', async code => {
  for (const [reads, why, log] of [['late', 'its code failed, and whoever runs the server is told why', 'its code failed: no sum: /home/somebody/work'],
    ['gives it', 'what it gave of /a does not fit: "sum" is not of the sort its definition says, or is none of its "one of"', 'what it gave of /a does not fit: sum: "/home/somebody/work" is not a number']] as const) {
    await running?.close()
    await define(code, undefined, { reads })
    const { session, look, request } = await begun()
    await running!.pass(1)
    await request('/a', 'set', { parameters: { says: 'private' } })
    await running!.pass(1)
    expect((await look('/a')).engine.stands?.why).toBe(why)
    expect(running!.told).toContain(`an engine with the program "${LIST}" in the session ${session}: ${log}`)
    await nowhereSaid()
  }
}, 30_000)

test.each(['reader', 'reader apart'])('with the code "%s" an engine reads the files that come with its program, with none running, and only those the list says, as it says them', async code => {
  const of = 'of the program "try/reader-1/edition.json"', hash = (text: string): string => `sha256:${new Bun.CryptoHasher('sha256').update(text).digest('hex')}`
  expect(await readBy(code, ['refusals.json', 'names/graph.json', 'unsaid.json', '../other.json', '/etc/hosts', 'C:\\hosts', 'names\\..\\refusals.json'])).toEqual(['["It is shut."]', '{}',
    `The list ${of} says no file "unsaid.json".`,
    ...['../other.json', '/etc/hosts', 'C:\\hosts', 'names\\..\\refusals.json'].map(name => `"${name}" leads out of the folder ${of}, or may.`)])
  expect(await running!.held.memory()).toBe(0)
  // What is changed under the same server, or is gone, is not given any more, and no list with a name that leads out is one to start from.
  const list = 'programs/try/reader-1/edition.json', naming = async () => ({ file: 'try/reader-1/edition.json', checksum: `sha256:${await sha256(join(place.folder, list))}`, list: true }) as const
  const named = await naming()
  await place.write('programs/try/reader-1/changed.json', 'later')
  await rm(join(programs, 'try/reader-1/gone.json'))
  await expect(running!.held.read(named, 'changed.json')).rejects.toThrow(`The file "changed.json" ${of} on this server is not the one its list says: it has the checksum ${hash('later')}, and ${hash('after')} is said.`)
  await expect(running!.held.read(named, 'gone.json')).rejects.toThrow(`This server has no file "gone.json" ${of}.`)
  expect((await running!.held.read(named, 'refusals.json')).length).toBe(15)
  await place.write('programs/try/reader-1/refusals.json', '["It is open."]')
  await expect(running!.held.read(named, 'refusals.json')).rejects.toThrow('is not the one its list says')
  await place.write(list, JSON.stringify({ files: { '../other.json': hash('["It is shut."]').slice(7) } }))
  await expect(running!.held.start(await naming(), '../other.json', [])).rejects.toThrow(`"../other.json" leads out of the folder ${of}, or may.`)
  // One it does not see to makes it stand, as whatever its code throws; the words are for whoever runs the server.
  expect(await readBy(code, ['throws'])).toBe('its code failed, and whoever runs the server is told why')
  expect(running!.told.at(-1)).toContain(`its code failed: The list ${of} says no file "throws".`)
}, 30_000)

test('a file that comes with a program is not read where the program is not there, is another or is one file, nor where it is too large', async () => {
  expect(await readBy('reader', ['refusals.json'], { folder: join(place.folder, 'nowhere') })).toBe('This server has no program "try/reader-1/edition.json".')
  expect(await readBy('reader', ['refusals.json'], { program: { checksum: 'sha256:77ab03' } })).toStartWith('The program "try/reader-1/edition.json" on this server is not the one the definition names: it has the checksum sha256:')
  expect(await readBy('reader', ['refusals.json'], { program: { list: undefined } })).toEqual(['The program "try/reader-1/edition.json" is one file, and has no "refusals.json".'])
  expect(await readBy('reader', ['refusals.json', 'names/graph.json'], { limits: { programFileBytes: 14 } })).toEqual(['The file "refusals.json" of the program "try/reader-1/edition.json" has 15 bytes, and an engine reads one of at most 14.', '{}'])
  expect(await readBy('reader', ['refusals.json'], { limits: { programFileBytes: 15 } })).toEqual(['["It is shut."]'])
}, 30_000)

test('its memory counts under the mark: what the server has in use without it is under it, and with it no session starts', async () => {
  await define('adder')
  // How large a program is, and how fast it grows to that, is the system's: the mark is set by what was read once both have answered.
  const mark = 1e12
  let server = 0
  running = await start(place.folder, { memory: mark }, undefined, false, () => server, programs)
  const { session } = await running.send(one, { do: 'start', scenario: 'try/two adders' }) as Done, starts = (): Promise<Answer> => running!.send(one, { do: 'start', scenario: 'try/room' })
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  await running.pass(1)
  const both = await running.held.memory()
  expect(both).toBeGreaterThan(0)
  server = mark - 2 * both
  expect((await starts()).done).toBe(true)
  server = mark - both / 2
  expect(await starts()).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining('leaves no room for this scenario: ') })
  await running.send(one, { do: 'request', session: session!, component: '/', from: '/desk', action: 'end' })
  expect((await starts()).done).toBe(true)
}, 30_000)

const FULL = { done: false, because: 'limit', why: expect.stringContaining('leaves no room for this scenario: ') }
test.each(['adder', 'adder apart'])('with the code "%s" a program that has not answered yet counts with what is set for that, also before it is there, and from its first answer with what is read', async code => {
  await define(code)
  // No size of a program is taken for known: the figure is far more than any has, and the mark lies between two sessions' and three's.
  // Nor is the system asked, which the test before this one tries: Windows takes most of a second for each answer, and here it is asked at every start.
  const figure = 1e12, mark = 4.5 * figure, has = 5e7
  running = await start(place.folder, { memory: mark, programStartingBytes: figure }, undefined, false, undefined, programs, async ids => new Map(ids.map(id => [id, isThere(id) ? has : 0])))
  const begin = () => running!.send(one, { do: 'start', scenario: 'try/two adders' }) as Promise<Done>, { held } = running
  // Three in the same moment: the third is not started, and neither is a program of it.
  const three = await Promise.all([begin(), begin(), begin()]), taken = three.filter(answer => answer.done)
  expect(taken).toHaveLength(2)
  expect(three.find(answer => !answer.done)).toMatchObject(FULL)
  expect(await held.memory()).toBe(4 * figure)
  // One without programs is under the mark, and starts.
  expect((await running.send(one, { do: 'start', scenario: 'try/room' })).done).toBe(true)
  // Once they have answered they count by what is read, and there is room again.
  await running.pass(0.5)
  expect(await held.memory()).toBe(4 * has)
  const fourth = await begin()
  expect(fourth.done).toBe(true)
  expect(await held.memory()).toBeGreaterThanOrEqual(2 * figure)
  // One that ended counts nothing.
  await Promise.all([...taken, fourth].map(async ({ session }) => {
    await running!.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
    expect((await running!.send(one, { do: 'request', session: session!, component: '/', from: '/desk', action: 'end' })).done).toBe(true)
  }))
  expect(await held.memory()).toBe(0)
}, 30_000)

test('no program is started past the mark: not in a scenario that names too many, not at a change, and not where a session goes on', async () => {
  await define('adder')
  const figure = 1e12, limits = { programStartingBytes: figure }
  running = await start(place.folder, { ...limits, memory: 1.5 * figure }, undefined, false, undefined, programs)
  expect(await running.send(one, { do: 'start', scenario: 'try/two adders' })).toMatchObject(FULL)
  expect(await running.held.memory()).toBe(0)
  await running.close()

  let server = 0
  running = await start(place.folder, { ...limits, memory: 2.5 * figure }, undefined, false, () => server, programs)
  const { session } = await running.send(one, { do: 'start', scenario: 'try/two adders' }) as Done
  const from = { do: 'request', session: session!, from: '/desk' }, sum = async (): Promise<Adder> => (await running!.send(one, { do: 'look', session: session!, from: '/desk', component: '/a' }) as unknown as { seen: Adder }).seen
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  await running.pass(1)
  const { id } = (await sum()).variables, again = { ...from, component: '/', action: 'set', with: { contains: { c: { of: 'try/adder' } } } }
  server = 2 * figure
  expect(await running.send(one, again)).toMatchObject(FULL)
  // It goes on as it was, with the program it had.
  await running.pass(1)
  expect((await sum()).variables.id).toBe(id)
  expect((await sum()).engine.stands).toBeUndefined()
  server = 0
  expect((await running.send(one, again)).done).toBe(true)
  await running.pass(1)

  // It rests, and goes on once there is room for its three programs.
  await running.close()
  server = 0
  running = await start(place.folder, { ...limits, memory: 3.5 * figure }, undefined, false, () => server, programs)
  server = figure
  expect(await running.send(one, { do: 'look', session: session!, from: '/desk', component: '/a' })).toMatchObject(FULL)
  expect(await running.held.memory()).toBe(0)
  server = 0
  expect((await sum()).engine.stands).toBeUndefined()
}, 30_000)

test('of a program of which the system does not say its memory the last that was read counts, and whoever runs the server is told once', async () => {
  let says = true
  const told: string[] = [], held = programsIn(programs, words => void told.push(words), { programFileBytes: 0, programStartingBytes: 0 }, async ids => new Map(says ? ids.map(id => [id, 7_000_000]) : []))
  const begin = () => held.start({ file: LIST, checksum, list: true }, RUN, ['lines.ts'])
  expect(await held.memory()).toBe(0)
  const first = await begin()
  expect(await held.memory()).toBe(7_000_000)
  says = false
  const second = await begin()
  for (let i = 0; i < 2; i += 1) expect(await held.memory()).toBe(7_000_000)
  expect(told).toEqual([expect.stringMatching(/ counts with the 7000000 bytes that were read last$/), expect.stringMatching(/ counts with nothing, for nothing was read of it before$/)])
  await Promise.all([first.end(), second.end()])
  expect(await held.memory()).toBe(0)
}, 30_000)

test('what each system says of the memory of a process is read, one that has ended has none, and what is not said is not taken for none', () => {
  expect(['Name:\trun\nState:\tS (sleeping)\nVmHWM:\t   50000 kB\nVmRSS:\t   40960 kB\nThreads:\t3\n', 'Name:\trun\nState:\tZ (zombie)\nThreads:\t1\n', 'Name:\trun\nState:\tR (running)\n', ''].map(inStatus))
    .toEqual([40960 * 1024, 0, undefined, undefined])
  expect([...inList('"run.exe","4711","Console","1","81.234 K"\r\n"a, b.exe","12","Services","0","1,024 K"\r\n"c.exe","13","Services","0","N/A"\r\n', true)]).toEqual([[4711, 81234 * 1024], [12, 1024 * 1024]])
  expect([...inList('    1  12000\n 4711 40960\n', false)]).toEqual([[1, 12000 * 1024], [4711, 40960 * 1024]])
  expect([inList('', true).size, inList('ERROR: Access denied\r\n', true).size, inList('', false).size]).toEqual([0, 0, 0])
})

test('when the server ends hard, its programs end with it', async () => {
  // Windows ends them, whatever they do. Elsewhere their input ends, and the service of the server ends one that goes on all the same.
  await place.write('server.ts', `import { programsIn } from ${JSON.stringify(join(import.meta.dir, '../programs.ts'))}
const program = await programsIn(${JSON.stringify(programs)}, () => {}, { programFileBytes: 0, programStartingBytes: 0 }).start({ file: '${LIST}', checksum: '${checksum}', list: true }, '${RUN}', ['lines.ts', '0', ${process.platform === 'win32' ? `'stays'` : ''}])
await program.send(new TextEncoder().encode('add 1\\n'))
process.stdout.write(await program.next())
setInterval(() => {}, 1000)`)
  const server = Bun.spawn([process.execPath, join(place.folder, 'server.ts')], { stdout: 'pipe', stderr: 'inherit', windowsHide: true })
  const said = new TextDecoder().decode((await server.stdout.getReader().read()).value), id = Number(said.split(' ')[1])
  expect(isThere(id)).toBe(true)
  server.kill('SIGKILL')
  await server.exited
  for (let i = 0; i < 100 && isThere(id); i += 1) await Bun.sleep(50)
  expect(isThere(id)).toBe(false)
}, 30_000)
