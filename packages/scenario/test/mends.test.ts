// What the model was found to say and the package did not do, each held by a test.
import { expect, test } from 'bun:test'
import { type Answer, type Definition, type Definitions, type Done, type EngineCode, type Given, checkDefinition, definitionsInMemory } from '../src/index.ts'
import { ONE, PUMP, TWO, UNIT, atDesk, begin, code, definition, done, from, handOf, refused, scenario, town } from './town.ts'

const means = 'm', deskOf = (role: object): object => definition('a/desk', means, { role: { for: ['person', 'engine'], ...role } })

test('78: a session whose engine requests at every step rests all the same, once no person and no AI has come for its seconds', async () => {
  const often = { ...code, often: () => ({ compute: (to: number, read: { roles: readonly string[] }) => ({ requests: read.roles.length === 0
    ? [{ component: '/hand', action: 'take' }] : [{ from: '/hand', component: '/amb', action: 'set', with: { variables: { along: to } } }] }) }) }
  const { session, look } = await atDesk('a/one', [deskOf({ sees: ['.'], changes: ['.'] }), definition('a/often', means, { engine: { code: 'often', moves: [] } }),
    scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, often: { of: 'a/often' }, hand: { of: 'a/desk' } })], { code: often as never })
  await session.pass(20)
  expect((await look('/amb')).written?.at(-1)).toMatchObject({ by: 'engine /often', action: 'set', answer: { done: true } })
  await session.pass(29)
  expect(session.is).toBe('running')
  await session.pass(2)
  expect(session.is).toBe('resting')
})

const helm = (session: Awaited<ReturnType<typeof atDesk>>['session'], turns: number, open = true): Promise<Answer> =>
  session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns }, once: 'hand', ...(open ? { open: true } : {}) })
test('105: what the engine refuses while a request is open is only answered: the line has the last that was carried out', async () => {
  const { session, look, variables } = await atDesk()
  done(await helm(session, 100))
  const before = await variables(PUMP)
  refused(await helm(session, 1400), 'engine', 'at most 1200')
  expect([await variables(PUMP), (await look(PUMP)).written]).toEqual([before, []])
  done(await helm(session, 200))
  // The data it is closed with are refused: that is the answer, and the request ends all the same.
  refused(await helm(session, 1500, false), 'engine', 'at most 1200')
  expect((await look(PUMP)).written).toMatchObject([{ n: 2, action: 'drive', with: { turns: 200 }, once: 'hand', answer: { done: true } }])
  refused(await helm(session, 300), 'message', 'belongs to another request')
})
test('105: where the first data are refused nothing is open, and it is written at once', async () => {
  const { session, look } = await atDesk()
  refused(await helm(session, 1400), 'engine', 'at most 1200')
  expect((await look(PUMP)).written).toMatchObject([{ n: 2, with: { turns: 1400 }, answer: { done: false } }])
})
test('69, 105: a keep of "/" ends no open request, whoever requests it', async () => {
  const { session, look } = await atDesk()
  done(await helm(session, 100))
  done(await session.request(TWO, { component: from, action: 'take' }))
  done(await session.request(TWO, { from, component: '/', action: 'keep', with: { as: 'agent/two/now', means } }))
  done(await helm(session, 200))
  expect((await look(PUMP)).written).toEqual([])
  done(await helm(session, 300, false))
  expect((await look(PUMP)).written).toMatchObject([{ with: { turns: 300 } }])
})

/** Someone who may change the yard and the ambulances, and sees nothing else: no plant, no other desk. */
const besideHidden = async (): Promise<{ readonly port: Definitions; readonly one: ReturnType<typeof handOf>; readonly two: ReturnType<typeof handOf> }> => {
  const { session, port, ...one } = await atDesk('a/one', [deskOf({ sees: ['yard', 'amb', 'car', 'mine'], requests: ['amb'], changes: ['yard', 'amb', 'car', 'mine'] }),
    definition('a/watch', means, { role: { for: ['person'], sees: ['yard', 'plant'] } }), scenario('a/one', {
      plant: { of: 'site/plant' }, street: { of: 'road/street' }, desk: { of: 'a/desk' }, mine: { of: 'a/watch' }, amb: { of: 'road/ambulance' },
      car: { of: 'road/ambulance', parameters: { home: 'plant/unit' }, connected: ['plant', 'amb'] },
      yard: { of: 'road/town', contains: { in: { of: 'road/town', contains: { gauge: { of: 'room/indicator', link: { to: '/plant/unit/rcp-a', as: { shows: 'flow' } } },
        car: { of: 'road/ambulance', parameters: { home: '/plant/unit', speed: 5 }, connected: ['/plant'] } } } } },
    })])
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  return { port, one: { ...one, ...handOf(session) }, two: handOf(session, TWO, '/desk') }
}
const LEFT_OUT = 'What this role may not see is left out of what was.'
test('48, 98: what was, after set, leaves out every name the role may not see, says so, and keeps the rest', async () => {
  const { one, two } = await besideHidden()
  const answers = [
    await two.to('set', '/car', { parameters: { home: null, speed: 9 }, connected: [] }),
    await two.to('set', '/yard/in/gauge', { link: null }),
    await two.to('set', '/mine', { role: { sees: ['yard'] } }),
    await two.to('set', '/yard', { contains: { in: { contains: { car: { parameters: { home: null } }, gauge: null } } } }),
  ]
  for (const answer of answers) { expect(JSON.stringify(answer.was)).not.toContain('plant'); expect(answer.told).toContain(LEFT_OUT); expect(answer.told).not.toContain('plant') }
  expect(answers[0]!.was).toEqual({ parameters: { speed: 2 }, connected: ['amb'] })
  expect(answers[2]!.was).toEqual({ role: { sees: ['yard'] } })
  // The line says no more, to nobody.
  for (const name of ['/car', '/yard', '/mine']) expect(JSON.stringify((await one.look(name, { since: 0 })).written)).not.toContain('plant')
  expect((await two.to('set', '/amb', { parameters: { speed: 3 } })).told).not.toContain(LEFT_OUT)
})
test('48, 98: what was, after take out or a new "of", leaves them out however far in, and can be sent back', async () => {
  const { two, port } = await besideHidden()
  const answers: Done[] = [await two.to('set', '/car', { of: 'road/ambulance' }), await two.to('take out', '/yard')]
  for (const answer of answers) { expect(JSON.stringify(answer.was)).not.toContain('plant'); expect(answer.told).toContain(LEFT_OUT) }
  // What was taken out the session keeps, with no name in it that the role may not see.
  expect((answers[1]!.was as { of: string }).of).toMatch(/^session\/try-1\/taken out \d+$/)
  const kept = await port.read((answers[1]!.was as { of: string }).of)
  expect(kept).toMatchObject({ contains: { in: { contains: { car: { parameters: { speed: 5 } } } } } })
  expect(JSON.stringify(kept)).not.toContain('plant')
  expect((await two.to('set', '/car', answers[0]!.was as object)).told).not.toContain(LEFT_OUT)
  expect(await two.seen('/car')).toMatchObject({ parameters: { speed: 2 }, connected: ['amb'] })
})

/** Writes into everything that was given, however far in. */
const spoil = (x: unknown): void => {
  if (typeof x !== 'object' || x === null) return
  for (const [name, inner] of Object.entries(x)) { spoil(inner); (x as { [name: string]: unknown })[name] = 'spoilt' }
}
test('54: what an agent is told and what it sent is its own: writing into it changes nothing in the session', async () => {
  const { session, answer, look, to } = await atDesk(), all = async (): Promise<string> =>
    JSON.stringify([await look('/'), await look('/amb'), await look(PUMP), await look(from), await session.look(ONE), await session.look(ONE, { from, word: 'a' })])
  const told: Answer[] = [], sent = { at: { pos: [1, 2, 0] }, parameters: { home: 'plant' }, connected: ['room'] }
  spoil(answer)
  spoil(await session.look(ONE, { from, component: '/', open: true }, one => { told.push(structuredClone(one)); spoil(one) }))
  const set = await to('set', '/amb', sent), before = await all()
  spoil(sent), spoil(set)
  for (const more of [{ component: '/' }, { component: '/amb' }, { component: PUMP }, { component: from }, {}, { word: 'a' }]) spoil(await session.look(ONE, { from, ...more }))
  expect(await all()).toBe(before)
  await to('start', '/amb')
  await session.pass(1)
  // Only what differs is told, against what was told and not against what the agent made of it.
  const last = told.at(-1) as Done
  expect((last.seen as { contains: object }).contains).toMatchObject({ amb: { variables: { along: expect.any(Number) } } })
  expect(JSON.stringify(told)).not.toContain('spoilt')
})

test('39, 78: a running session is written with what its engines carry, whatever is open, and runs on; a start goes on from what was written', async () => {
  const { session, port, look, variables } = await atDesk()
  await session.pass(2)
  done(await helm(session, 100))
  const told: Answer[] = [], seenNow = async (): Promise<string> => JSON.stringify([await look('/'), await look(PUMP), await look(UNIT)])
  done(await session.look(ONE, { from, component: '/', open: true }, one => told.push(one)))
  const before = await seenNow()
  await session.write()
  await session.write()
  expect([session.is, told, await seenNow()]).toEqual(['running', [], before])
  expect(await port.names('session')).toEqual(['session/try-1#2'])
  done(await helm(session, 200))
  done(await helm(session, 200, false))
  expect((await look(PUMP)).written).toMatchObject([{ with: { turns: 200 }, once: 'hand' }])
  // The server failed here: the session goes on from what was written, with whoever had a role.
  const again = await begin('session/try-1', [], { definitions: port }), one = handOf(again.session)
  expect([await one.variables(PUMP), (await one.look('/')).time]).toEqual([(JSON.parse(before) as [Done, { seen: { variables: never } }])[1].seen.variables, 2])
  await session.pass(5), await again.session.pass(5)
  expect((await one.variables(PUMP)).running).toEqual((await variables(PUMP)).running!)
})
test('39, 78: what an engine carries is in what is written and not in the session, and an engine that cannot give it stands only there', async () => {
  let gives = true
  const carrying: EngineCode = () => ({ compute: () => ({}), carries: read => (gives ? { [read.engine]: { more: { deep: [1, 2] } } } : (() => { throw new Error('not now') })()) })
  const { session, port, seen } = await atDesk('a/one', [definition('a/carrying', means, { engine: { code: 'carrying', moves: [] },
    variables: { more: { means, sort: 'data' } } }), scenario('a/one', { it: { of: 'a/carrying' } })], { code: { ...code, carrying } })
  await session.write()
  expect([(await port.read('session/try-1'))!.contains!.it, await seen('/it')]).toMatchObject([{ variables: { more: { deep: [1, 2] } } }, { engine: { 'computed to': 0 } }])
  expect((await seen('/it')).variables ?? {}).not.toHaveProperty('more')
  gives = false
  await session.write()
  expect([(await port.read('session/try-1'))!.contains!.it!.engine!.stands, (await seen('/it')).engine!.stands]).toEqual([{ time: 0, why: 'its code failed: not now' }, undefined])
  await session.rest()
  await session.write()
  expect(await port.names('session')).toEqual(['session/try-1#3'])
})
test('39, 68: what one engine carries has a limit of its own, and no text in it is held to the limit of a text that is sent', async () => {
  let many = 900
  const carrying: EngineCode = () => ({ compute: () => ({}), carries: read => ({ [read.engine]: { more: 'x'.repeat(many) } }) })
  const { session, port, to, tryTo } = await atDesk('a/one', [definition('a/carrying', means, { engine: { code: 'carrying', moves: [] }, variables: { more: { means, sort: 'text', for: ['engine'] } } }),
    scenario('a/one', { it: { of: 'a/carrying' }, other: { of: 'a/carrying' } })], { code: { ...code, carrying }, limits: { text: 40, carried: 1_000 } })
  // Each of the two carries nearly as much as one may.
  await to('keep', '/', { as: 'agent/one/a', means })
  expect((await port.read('agent/one/a'))!.contains!.it!.variables!.more).toBe('x'.repeat(900))
  many = 1_000
  refused(await tryTo('keep', '/', { as: 'agent/one/b', means }), 'engine', 'signs, and one engine carries at most 1000')
  await session.rest()
  expect((await port.read('session/try-1'))!.contains!.it!.engine!.stands?.why).toContain('at most 1000')
})

test('28: an engine takes in and out as many as it likes in one answer, and what is near is worked out once for all of them', async () => {
  // Once for each of them it would take longer than a test may.
  const many = 12_000, names = Array.from({ length: many }, (_, i) => `amb-${i}`), use = { of: 'road/ambulance' }
  const giving = (takesIn: object): EngineCode => () => ({ compute: () => ({}), carryOut: (request, read) => (request.action === 'bring'
    ? { done: true, takesIn: takesIn as never } : { done: true, takesOut: read.moves }) })
  const more = [definition('a/yard', means, { contains: {}, engine: { code: 'yard', moves: ['road/ambulance'] }, actions: { bring: { means }, clear: { means } } }),
    scenario('a/one', { yard: { of: 'a/yard' } })]
  const started = async (takesIn: object) => atDesk('a/one', more, { code: { ...code, yard: giving(takesIn) } })
  const { to, seen } = await started(Object.fromEntries(names.map(name => [name, use])))
  await to('bring', '/yard')
  expect([Object.keys((await seen('/yard')).contains!), (await seen('/yard/amb-7'))['moved by']]).toEqual([names, '/yard'])
  await to('clear', '/yard')
  expect((await seen('/yard')).contains).toBeUndefined()
  // One that is wrong among many: it is named, and nothing is taken in.
  for (const [wrong, why] of [[{ of: 'road/street' }, 'it takes in "b", which it does not move'], [{ of: 'road/nothing' }, 'it takes in "b": /yard/b: there is no definition'],
    [{ ...use, link: { to: 'c' } }, 'what it takes in does not fit: /yard/b']] as const) {
    const other = await started({ a: use, b: wrong })
    refused(await other.tryTo('bring', '/yard'), 'engine', why)
    expect((await other.seen('/yard')).contains).toBeUndefined()
  }
})
test('94: an action says what is lost by it, a look at its definition tells that, and a request of it is asked nothing more', async () => {
  const lamp = (loses: unknown): Definition => definition('a/lamp', means, { engine: { code: 'lamp', moves: [] }, actions: { smash: { means, loses } } }) as Definition
  for (const loses of ['', 3, null, ['It is gone.']]) expect(checkDefinition(lamp(loses)).faults).toMatchObject([{ in: 'actions.smash.loses', why: expect.stringContaining('is not a text') }])
  const { port, to } = await atDesk('a/one', [lamp('It is gone.'), scenario('a/one', { lamp: { of: 'a/lamp' } })], { code: { ...code, lamp: () => ({ compute: () => ({}), carryOut: () => ({ done: true, told: 'It is smashed.' }) }) } })
  expect((await port.read('a/lamp'))!.actions).toEqual({ smash: { means, loses: 'It is gone.' } })
  expect(await to('smash', '/lamp')).toMatchObject({ done: true, told: expect.stringContaining('smashed') })
})
test('28: an engine takes a component into what it moves in itself, and nowhere else', async () => {
  const holds = { contains: {} }, use = { of: 'road/ambulance', parameters: { speed: 3 } }
  const yard: EngineCode = () => ({ compute: () => ({}), carryOut: request => ({ done: true, takesIn: { [request.with.into as string]: use } }) })
  const { to, tryTo, seen } = await atDesk('a/one', [definition('a/shed', means, holds), definition('a/hut', means, holds),
    definition('a/yard', means, { contains: { shed: { of: 'a/shed' }, hut: { of: 'a/hut' } }, engine: { code: 'yard', moves: ['road/ambulance', 'a/shed'] },
      actions: { bring: { means, with: { into: { sort: 'text', means } } } } }), scenario('a/one', { yard: { of: 'a/yard' } })], { code: { ...code, yard } })
  await to('bring', '/yard', { into: 'shed/amb' })
  // Whoever sees what it was taken into is told of it as of any other component.
  expect((await seen('/yard/shed')).contains).toMatchObject({ amb: { of: 'road/ambulance#1' } })
  expect(await seen('/yard/shed/amb')).toMatchObject({ 'moved by': '/yard', parameters: { speed: 3 } })
  // Into what it does not move, into what is not there, over what is there already, and out of itself.
  for (const [into, why] of [['hut/amb', 'where nothing is that it moves'], ['none/amb', 'where nothing is that it moves'], ['shed/amb', 'it is there already'], ['../amb', 'that is no name']] as const)
    refused(await tryTo('bring', '/yard', { into }), 'engine', why)
  expect(Object.keys((await seen('/yard')).contains!)).toEqual(['shed', 'hut'])
})

test('8, 74: a definition that names one written again with no number gets the next number too, and each earlier number means what it meant', async () => {
  const port = definitionsInMemory([...town, scenario('a/one', { town: { of: 'site/town' } })])
  await port.write({ ...(await port.read('road/ambulance'))!, name: 'road/ambulance', means: 'Another one.' })
  expect(await Promise.all(['road/ambulance', 'road/crew ambulance', 'site/town', 'a/one', 'road/street'].map(name => port.find(name))))
    .toEqual(['road/ambulance#2', 'road/crew ambulance#2', 'site/town#2', 'a/one#2', 'road/street#1'])
  const ofs = async (name: string): Promise<(string | undefined)[]> => Object.values((await port.read(name))!.contains!).map(one => one?.of)
  expect([await ofs('a/one#1'), await ofs('a/one#2'), (await ofs('site/town#1'))[2]]).toEqual([['site/instructor#1', 'site/town#1'], ['site/instructor', 'site/town'], 'road/ambulance#1'])
})
test('69: what is kept says "of" only where it differs, and starts as it was kept', async () => {
  const { to, port, session } = await atDesk('a/one', [scenario('a/one', { amb: { of: 'road/ambulance' }, yard: { of: 'road/town', contains: { far: { of: 'road/ambulance' } } } })])
  await to('set', '/yard/far', { parameters: { speed: 9 } })
  await to('take in', '/', { name: 'new', of: 'road/ambulance' })
  await to('keep', '/', { as: 'agent/one/a', means })
  const { of, contains } = (await port.read('agent/one/a')) as Definition
  expect([of, contains]).toEqual(['a/one#1', { yard: { contains: { far: { parameters: { speed: 9 } } } } , new: { of: 'road/ambulance#1' } } as never])
  await port.write({ ...(await port.read('road/ambulance'))!, name: 'road/ambulance', means: 'Another one.' })
  const again = await atDesk('agent/one/a', [], { definitions: port, name: 'try-2' })
  for (const name of ['/amb', '/yard/far', '/new']) expect((await again.seen(name)).of).toBe('road/ambulance#1')
  await session.pass(1)
  expect((await again.seen('/yard/far')).parameters).toMatchObject({ speed: 9 })
})
test('69: what a scenario sets of a component further in, with no "of" said, is kept whether or not it has changed since', async () => {
  const { to, port, session } = await atDesk('a/one', [definition('a/both', means, { contains: { far: { of: 'road/ambulance' } } }), scenario('a/one', {
    both: { of: 'a/both', contains: { far: { variables: { along: 7 }, parameters: { speed: 5 } } } }, yard: { of: 'road/town' } })])
  await to('keep', '/', { as: 'agent/one/a', means })
  await to('keep', '/both', { as: 'agent/one/both', means })
  await session.rest()
  const again = await atDesk('agent/one/a', [], { definitions: port, name: 'try-2' })
  await again.to('take in', '/', { name: 'other', of: 'agent/one/both' })
  for (const name of ['/both/far', '/other/far']) expect(await again.seen(name)).toMatchObject({ parameters: { speed: 5 }, variables: { along: 7 } })
  expect(await handOf(session).variables('/both/far')).toMatchObject({ along: 7 })
})

test('32, 37: the program of an engine starts when its code calls for it, once, and ends with it: at rest, at the end, taken out and standing', async () => {
  const lives = new Map<number, (last: string) => void>(), asked: unknown[] = [], own = { file: 'a/program', checksum: 'sha256:1' }
  const programs: NonNullable<Given['programs']> = async (...one) => {
    const id = asked.push(one), said: string[] = []
    let tell = (_last: string): void => undefined
    const ended = new Promise<string>(done => { tell = done })
    lives.set(id, last => { if (lives.delete(id)) tell(last) })
    return { ended, end: async () => lives.get(id)?.(''), send: async bytes => void said.push(new TextDecoder().decode(bytes)), next: async () => (lives.has(id) ? new TextEncoder().encode(`${said.shift()} of ${id}`) : undefined) }
  }
  const held: EngineCode = async read => {
    const program = await read.program!('unit', ['quick'])
    expect((await read.program!()).send).toBe(program.send)
    expect([read.program!.file, program.file]).toEqual(['a/program', 'a/program'])
    return { compute: async to => { await program.send(new TextEncoder().encode(String(to))); return { variables: { [read.engine]: { says: new TextDecoder().decode(await program.next()) } } } } }
  }
  const all = [definition('a/held', means, { engine: { code: 'held', moves: [], program: own }, variables: { says: { means, sort: 'text' } } }), definition('a/other', means, { engine: { code: 'other', moves: [], program: own } }),
    scenario('a/one', { it: { of: 'a/held' }, two: { of: 'a/held' }, no: { of: 'a/other' } })], given = { code: { ...code, held, other: (() => ({ compute: () => ({}) })) as EngineCode }, programs }
  const { session, seen, to } = await atDesk('a/one', all, given)
  // One whose code does not call for it has none.
  expect(asked).toEqual([[own, 'unit', ['quick']], [own, 'unit', ['quick']]])
  await session.pass(1)
  expect([await seen('/it'), await seen('/two')]).toMatchObject([{ variables: { says: '1 of 1' } }, { variables: { says: '1 of 2' } }])
  await to('take out', '/two')
  expect([...lives.keys()]).toEqual([1])
  await session.rest()
  expect([...lives.keys()]).toEqual([])
  expect((await seen('/it')).variables).toMatchObject({ says: '1 of 1' })
  await session.pass(1)
  expect((await seen('/it')).variables).toMatchObject({ says: '2 of 3' })
  lives.get(3)!('with exit code 3')
  await session.pass(1)
  expect((await seen('/it')).engine!.stands).toEqual({ time: 2, why: 'Its program ended by itself, with exit code 3.' })
  await to('set', '/it', { of: 'a/held' })
  await session.pass(1)
  expect([(await seen('/it')).engine!.stands, [...lives.keys()]]).toEqual([undefined, [4]])
  await to('end', '/')
  expect([...lives.keys()]).toEqual([])
  const none = await atDesk('a/one', all, { code: given.code })
  expect((await none.seen('/it')).engine!.stands?.why).toBe('This server has no program "a/program".')
})

test('5, 37: what an engine gives is held to "one of" as to its sort, of a list each item; limits are for what agents say, and it may pass them', async () => {
  const gives = (variables: object, as = 'variables'): Partial<Given> => ({ code: { ...code, lamp: () => ({ compute: (to: number, read: { engine: string }) => (to > 0 ? { [as]: { [read.engine]: variables } } : {}) }) } as never })
  const said = [deskOf({ sees: ['.'], changes: ['.'] }), definition('a/lamp', means, { engine: { code: 'lamp', moves: [] }, variables: {
    lamps: { sort: ['text'], is: [], 'one of': ['head', 'fog'], means }, shines: { is: 'off', 'one of': ['off', 'on'], means }, heat: { is: 1, limits: [0, 10], means } } }),
  scenario('a/one', { lamp: { of: 'a/lamp' }, amb: { of: 'road/ambulance' }, hand: { of: 'a/desk' } })]
  for (const [variables, why] of [
    [{ lamps: ['head', 'horn'] }, 'what it gave of /lamp does not fit: lamps[1]: "horn" is none of "head", "fog"'], [{ shines: 'broken' }, 'what it gave of /lamp does not fit: shines: "broken" is none of "off", "on"'],
    [{ lamps: ['head', 7] }, 'what it gave of /lamp does not fit: lamps[1]: 7 is not a text'], [{ lamps: ['fog', 'fog'], shines: 'on' }, undefined], [{ lamps: [], shines: null }, undefined], [{ heat: 12 }, undefined]] as const) {
    const { session, look } = await atDesk('a/one', said, gives(variables))
    await session.pass(1)
    const { seen } = await look('/lamp') as unknown as { seen: { variables: object; engine: { stands?: { why: string } } } }
    expect(seen.engine.stands?.why).toBe(why as never)
    expect(seen.variables).toMatchObject(why === undefined ? variables : { lamps: [], shines: 'off' })
    // What it writes into its lines is held to the same, and no line is written where it does not fit.
    const log = await atDesk('a/one', said, gives(variables, 'writes'))
    await log.session.pass(1)
    const wrote = done(await log.look('/lamp')) as unknown as { seen: { engine: { stands?: { why: string } } }; written: readonly object[] }
    expect(wrote.seen.engine.stands?.why).toBe(why?.replace('gave', 'writes') as never)
    expect(wrote.written).toMatchObject(why === undefined ? [{ component: '/lamp', variables }] : [])
  }
})

test('6, 69: what an engine computed past a limit is kept, starts again, and goes on; what a person or an AI says is held to the limits', async () => {
  const warm: EngineCode = () => ({ compute: (to, read) => ({ variables: { [read.engine]: { heat: to > 0 ? 12 + to / 100 : read.component(read.engine)!.variables.heat! } } }) })
  const variables = { heat: { is: 1, limits: [0, 10], means } }, lamp = { code: 'warm', moves: [] }
  const said = [deskOf({ sees: ['.'], requests: ['.'], changes: ['.'] }), definition('a/lamp', means, { engine: lamp, variables }), scenario('a/one', { lamp: { of: 'a/lamp' }, amb: { of: 'road/ambulance' } }),
    // The scenario itself is an engine too: what it computed stands at the top of what is kept.
    scenario('a/whole', { amb: { of: 'road/ambulance' } }, { engine: lamp, variables })]
  for (const [name, where] of [['a/one', '/lamp'], ['a/whole', '/']] as const) {
    const given = { code: { ...code, warm } }, { session, port } = await atDesk(name, said, given), heat = async (of: Awaited<ReturnType<typeof atDesk>>): Promise<unknown> => ((await of.look(where)) as unknown as { seen: { variables: { heat: number } } }).seen.variables.heat
    await session.pass(1)
    done(await session.request(ONE, { from, component: '/', action: 'keep', with: { as: 'agent/one/warm', means } }))
    const again = await atDesk('agent/one/warm', [], { ...given, definitions: port, name: 'try-2' })
    expect(await heat(again)).toBeCloseTo(12.01, 6)
    await again.session.pass(1)
    expect(await heat(again)).toBeGreaterThan(12)
    // It is set back, rests and goes on.
    await again.session.keepItself(5); await again.session.pass(2)
    const { seen } = done(await again.session.look(ONE, { from, component: '/' })) as unknown as { seen: { session: { 'goes back to': number[] } } }
    done(await again.session.request(ONE, { from, component: '/', action: 'set', with: { of: `session/try-2/time ${seen.session['goes back to'][0]}` } }))
    await again.session.rest()
    expect(await heat(again)).toBeGreaterThan(12)

    // A scenario over what was kept, written by hand: it may leave the 12 as it is, and says no other past the limits.
    const over = (heat?: number): object => ({ form: 'definition/1', name: 'a/over', means, contains: { instructor: { of: 'site/instructor' }, old: { of: 'agent/one/warm', ...(heat === undefined ? {} : where === '/' ? { variables: { heat } } : { contains: { lamp: { variables: { heat } } } }) } } })
    for (const [heat, why] of [[undefined, undefined], [9, undefined], [11, 'heat: 11 is outside its limits']] as const) {
      const kept = (await port.read('agent/one/warm'))!, { answer } = await begin('a/over', [...said, kept, over(heat)], { code: given.code, name: 'try-3' })
      if (why === undefined) done(answer); else refused(answer, 'data', why)
    }
    refused(await session.request(ONE, { from, component: where, action: 'set', with: { variables: { heat: 11 } } }), 'data', 'heat: 11 is outside its limits')
  }
  // What the session kept is taken in and set again as it was; what is said beside its name is held, further in too, and when it is set back.
  const { session, port, look, to, tryTo } = await atDesk('a/one', [...said, scenario('a/yard', { lamp: { of: 'a/lamp' } })], { code: { ...code, warm: read => (read.component(read.engine)!.variables.heat === 12
    ? { compute: () => ({}) } : warm(read)) } })
  const heat = async (name: string): Promise<unknown> => ((await look(name)) as unknown as { seen: { variables: { heat: number } } }).seen.variables.heat
  await to('take in', '/', { name: 'yard', of: 'a/yard' })
  await session.pass(1)
  for (const [out, lamp, over] of [['lamp', '/lamp', (heat: number) => ({ variables: { heat } })], ['yard', '/yard/lamp', (heat: number) => ({ contains: { lamp: { variables: { heat } } } })]] as const) {
    const { was } = await to('take out', `/${out}`)
    refused(await tryTo('take in', '/', { ...was, ...over(12) }), 'data', 'heat: 12 is outside its limits')
    refused(await tryTo('take in', '/', { ...was, ...over(-1) }), 'data', 'heat: -1 is outside its limits')
    await to('take in', '/', was as object)
    expect(await heat(lamp)).toBeCloseTo(12.01, 6)
    await to('keep', `/${out}`, { as: `session/try-1/${out}`, means })
    refused(await tryTo('set', `/${out}`, { of: `session/try-1/${out}`, ...over(12) }), 'data', 'heat: 12 is outside its limits')
    await to('set', `/${out}`, { of: `session/try-1/${out}` })
    expect(await heat(lamp)).toBeCloseTo(12.01, 6)
  }
  await session.keepItself(5); await session.pass(2)
  const { session: { 'goes back to': [time] } } = (await look('/') as unknown as { seen: { session: { 'goes back to': number[] } } }).seen, of = `session/try-1/time ${time}`
  refused(await tryTo('set', '/', { of, contains: { lamp: { variables: { heat: 11 } } } }), 'data', 'heat: 11 is outside its limits')
  await to('set', '/', { of })
  expect(await heat('/lamp')).toBeCloseTo(12.01, 6)
  // Beside what the session kept, a definition that is not for the agent is refused, as it is anywhere.
  await port.write({ form: 'definition/1', name: 'agent/two/own', means, kept: true, of: 'road/ambulance' })
  const hidden = { contains: { more: { of: 'agent/two/own' } } }, { was } = await to('take out', '/yard')
  refused(await tryTo('take in', '/', { ...was, ...hidden }), 'name', 'agent/two/own#1 is not for person one')
  refused(await tryTo('set', '/', { of, ...hidden }), 'name', 'agent/two/own#1 is not for person one')

  // No file that people write passes for one a session wrote.
  const by = (name: string, more: object): unknown => checkDefinition({ form: 'definition/1', name, means, variables: { heat: { is: 12, limits: [0, 10], means } }, ...more }).faults?.map(fault => fault.in)
  expect([by('a/lamp', {}), by('a/lamp', { kept: true }), by('agent/one/lamp', {}), by('agent/one/lamp', { kept: true })]).toEqual([['variables.heat.is'], ['name'], ['variables.heat.is'], undefined])
})

/** A fresh session, with a reader of its own, of what lies in the port: whoever started it leads it. */
const fresh = (port: Definitions, name: string, scenario: string): ReturnType<typeof atDesk> => atDesk(scenario, [], { definitions: port, name })
test('8, 69: a scenario that is started, changed and kept again under its own name starts by that name, as often as that is done', async () => {
  const as = 'agent/one/h7', first = await atDesk(), { port } = first, along: number[] = []
  await first.to('start', '/amb')
  await first.session.pass(2)
  await first.to('keep', '/', { as, means })
  for (const number of [2, 3, 4]) {
    const { to, session, variables } = await fresh(port, `try-${number}`, as)
    along.push((await variables('/amb')).along as number)
    await session.pass(2)
    await to('keep', '/', { as, means, 'begun from': number - 1 })
    expect(await port.read(as)).toMatchObject({ name: `${as}#${number}`, of: `${as}#${number - 1}` })
  }
  const last = await fresh(port, 'try-5', as)
  expect([...along, (await last.variables('/amb')).along]).toEqual([4, 8, 12, 16])
  expect((await last.look('/')).seen).toMatchObject({ of: `${as}#4` })
  // Each earlier one starts by its number, as it was kept.
  expect((await (await fresh(port, 'try-6', `${as}#2`)).variables('/amb')).along).toBe(8)
})
test('8, 69: kept under another name and then under the first again, it starts by both', async () => {
  const { to, port } = await atDesk(), a = 'agent/one/a', b = 'agent/one/b'
  await to('keep', '/', { as: a, means })
  await (await fresh(port, 'try-2', a)).to('keep', '/', { as: b, means })
  await (await fresh(port, 'try-3', b)).to('keep', '/', { as: a, means, 'begun from': 1 })
  expect([await port.read(a), await port.read(b)]).toMatchObject([{ name: `${a}#2`, of: `${b}#1` }, { name: `${b}#1`, of: `${a}#1` }])
  for (const [i, name] of [a, b].entries()) done((await begin(name, [], { definitions: port, name: `try-${4 + i}` })).answer)
})
test('8: a component that is kept again under its own name is taken in by that name', async () => {
  const { to, port } = await atDesk(), as = 'agent/one/fast one'
  await to('keep', '/amb', { as, means })
  for (const number of [2, 3]) {
    const again = await fresh(port, `try-${number}`, 'site/town')
    await again.to('take in', '/', { name: 'more', of: as })
    await again.to('start', '/more')
    await again.session.pass(1)
    await again.to('keep', '/more', { as, means, 'begun from': number - 1 })
    expect(await port.read(as)).toMatchObject({ name: `${as}#${number}`, of: `${as}#${number - 1}` })
  }
  const last = await fresh(port, 'try-4', 'site/town')
  await last.to('take in', '/', { name: 'more', of: as })
  expect((await last.variables('/more')).going).toBe(true)
})
test('8, 20: a definition that is of itself in a circle is refused, with numbers and with none, of one or of several', async () => {
  const of = (name: string, base: string): object => definition(name, means, { of: base })
  for (const circle of [[of('a/one', 'a/one')], [of('a/one', 'a/one#1')], [of('a/one', 'a/two'), of('a/two', 'a/one')], [of('a/one', 'a/two#1'), of('a/two', 'a/one#1')],
    [of('a/one', 'a/two'), of('a/two', 'a/three#1'), of('a/three', 'a/one')]])
    refused((await begin('a/one', circle)).answer, 'name', 'is of itself')
  // It is entered from outside, and written anew: the newest of each is of the newest of the other.
  refused((await begin('a/in', [of('a/in', 'a/one'), of('a/one', 'site/town'), of('a/two', 'a/one'), of('a/one', 'a/two')])).answer, 'name', 'is of itself')
})
test('what an engine requests is held to what a message is: else it is a line of the engine that can be read, and the engine hears why', async () => {
  const heard: unknown[] = [], slips = [{ component: '/amb', action: 'Start' }, { component: '/amb.along', action: 'start' }, { component: '/amb', action: 'set', with: { paramters: {} } }]
  const wants: EngineCode = () => ({ compute: (to, read) => {
    heard.push(...read.requested.filter(one => !one.done).map(one => [one.action, one.why]))
    return { requests: read.roles.length === 0 ? [{ component: '/hand', action: 'take' }] : to === 2 ? slips.map(one => ({ from: '/hand', ...one })) as never : [] }
  } })
  const { session, look, port } = await atDesk('a/one', [deskOf({ sees: ['.'], requests: ['.'], changes: ['.'] }), definition('a/wants', means, { engine: { code: 'wants', moves: [] } }),
    scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, wants: { of: 'a/wants' }, hand: { of: 'a/desk' } })], { code: { ...code, wants } })
  await session.pass(4)
  expect(heard).toEqual(slips.map(({ action }) => [action, expect.stringContaining('is not understood')]))
  expect((await look('/wants')).written).toMatchObject(slips.map(one => ({ component: '/wants', action: 'request', with: one, answer: { done: false, because: 'message' } })))
  expect((await look('/amb')).written ?? []).toEqual([])
  // It rests, what was written can be read, and it goes on.
  await session.rest()
  expect(checkDefinition(await port.read('session/try-1')).faults).toBeUndefined()
  done((await begin('session/try-1', [], { definitions: port, code: { ...code, wants } })).answer)
})
test('76, 78: nothing is of a session as it rests', async () => {
  const { session, tryTo, to } = await atDesk()
  await session.write()
  for (const of of ['session/try-1', 'session/try-1#1']) {
    refused(await tryTo('set', '/', { of }), 'name', 'as it rests')
    refused(await tryTo('take in', '/', { name: 'again', of }), 'name', 'as it rests')
  }
  await session.rest()
  expect((await to('start', '/amb')).done).toBe(true)
})
test('37, 78: an engine that did not start when the session went on is tried again the next time', async () => {
  const { session, port } = await atDesk()
  await session.pass(2), await session.rest()
  const late = { ...code, street: () => ({ done: false as const, why: 'it was late' }) }, first = await begin('session/try-1', [], { definitions: port, code: late })
  expect(first.session.goesOn).toBe(false)
  await first.session.write(), await first.session.rest()
  expect((await begin('session/try-1', [], { definitions: port })).session.goesOn).toBe(true)
})
