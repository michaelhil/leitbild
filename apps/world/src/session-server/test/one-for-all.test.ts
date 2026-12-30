// Code in one worker for the engines of all sessions: they share it, and one that holds it up costs the others a moment and none of what they carried.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Engine, isRefusal, readOf, type Variables } from '@leitbild/scenario'
import { engineCodeIn } from '../engine-code.ts'
import { type InWorker, type Room, codeInOneWorker, forOneSession, isForAll, isInWorker } from '../in-worker.ts'
import { SERVER_LIMITS } from '../limits.ts'
import { onFiles } from '../on-files.ts'
import { ownProgramsIn } from '../own-programs.ts'
import { REAL, temporary } from './room.ts'

let place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await place.clean() })

/** It adds what it is told in each step and carries the sum. `made`: how many were started in its worker; `ended`: how many were ended there. It can hang,
 *  when it starts too, or wait and let the others go on. */
const ADDING = `let made = 0, ended = 0
export const engine = async started => {
  const said = read => read.component(read.engine).parameters
  if (said(started).refuses) return { done: false, why: 'it does not want to' }
  if (said(started).hangs === 'start') while (true) {}
  made += 1
  let sum = started.component(started.engine).variables.kept ?? 0
  return {
    compute: async (to, read) => {
      const { adds, hangs, waits } = said(read)
      if (hangs) while (true) {}
      if (waits) await Bun.sleep(waits * 1000)
      sum += adds
      return { variables: { [read.engine]: { sum, made, ended } } }
    },
    carryOut: () => ({ done: true, told: String(sum) }),
    carries: read => ({ [read.engine]: { kept: sum } }),
    end: () => { ended += 1 },
  }
}`
const code = async (has = 0.4) => {
  await place.write('adding.ts', ADDING)
  return forOneSession({ adding: codeInOneWorker(pathToFileURL(join(place.folder, 'adding.ts')).href, has, undefined, 3) }).adding!
}
const reads = (engine: string, parameters: object, variables: object = {}): ReturnType<typeof readOf> => readOf(engine, { [engine]: { parameters: { adds: 1, ...parameters }, variables } } as never, {})
/** One session's engine: what it computes is what its variables then are, as a session has it. */
const session = async (from: Awaited<ReturnType<typeof code>>, name: string) => {
  const engine = await from(reads(name, {})) as Engine
  let has: Variables[string] = {}
  return {
    engine, step: async (more: object = {}): Promise<unknown> => {
      const gave = await (async () => engine.compute(1, reads(name, more, has)))().catch((failure: Error) => failure.message)
      if (typeof gave === 'string' || isRefusal(gave)) return gave
      has = { ...has, ...gave.variables![name] }
      return gave.variables![name]
    },
    /** Steps until it is there again, and gives that step. */
    back: async function (): Promise<unknown> { for (;;) { const gave = await this.step() as { readonly prepares?: unknown }; if (gave.prepares !== true) return gave; await Bun.sleep(10) } },
  }
}

test('the engines of two sessions are in one worker, and each goes by its own', async () => {
  const from = await code(), first = await session(from, '/a'), second = await session(from, '/b')
  expect([await first.step(), await first.step(), await second.step({ adds: 10 })]).toEqual([{ sum: 1, made: 2, ended: 0 }, { sum: 2, made: 2, ended: 0 }, { sum: 10, made: 2, ended: 0 }])
  await first.engine.end!()
  expect(await second.step({ adds: 10 })).toEqual({ sum: 20, made: 2, ended: 1 })
  await second.engine.end!()
  // The last one took the worker with it.
  const third = await session(from, '/c')
  expect(await third.step()).toEqual({ sum: 1, made: 1, ended: 0 })
  await third.engine.end!()
  expect(await from(reads('/d', { refuses: true }))).toMatchObject({ done: false, why: 'it does not want to' })
})

test('one that hangs is started again once and then stands; the other is started again each time, on what it last carried', async () => {
  const from = await code(), bad = await session(from, '/bad'), good = await session(from, '/good')
  await good.step({ adds: 5 }); expect(await good.engine.carries!(reads('/good', {}))).toEqual({ '/good': { kept: 5 } }); await good.step({ adds: 7 })
  // It waits behind the one that hangs, and is told in time that it is being started again.
  expect(await Promise.all([bad.step({ hangs: true }), good.step()])).toEqual([{ prepares: true }, { prepares: true }])
  expect(await good.engine.carryOut!({ component: '/good', action: 'tell' } as never, reads('/good', {}))).toMatchObject({ done: false, why: expect.stringContaining('started again') })
  expect(await good.engine.carries!(reads('/good', {}))).toEqual({ '/good': { kept: 5 } })
  expect(await good.back()).toMatchObject({ sum: 6, prepares: null })
  expect(await good.step()).not.toHaveProperty('prepares')
  expect(await bad.back()).toMatchObject({ sum: 1, prepares: null })
  expect(await bad.step({ hangs: true })).toContain('its worker was stopped')
  expect(await bad.step()).toContain('its worker was stopped')
  // It was not at work when that worker was stopped, and finds out with its next step.
  expect(await good.step()).toEqual({ prepares: true })
  expect(await good.back()).toMatchObject({ sum: 6 })
  await Promise.all([bad.engine.end!(), good.engine.end!()])
}, 20_000)

test('one that takes too long and lets the others go on is started again alone, and what it held there is let go of', async () => {
  const from = await code(), slow = await session(from, '/slow'), good = await session(from, '/good')
  expect(await slow.step({ waits: 1 })).toEqual({ prepares: true })
  expect(await good.step()).toMatchObject({ sum: 1 })
  expect(await slow.back()).toMatchObject({ sum: 1, prepares: null })
  await Bun.sleep(800)
  expect(await good.step()).toEqual({ sum: 2, made: 3, ended: 1 })
  await Promise.all([slow.engine.end!(), good.engine.end!()])
}, 20_000)

test('one that hangs when it first starts does not start, and the others go on', async () => {
  const from = await code(), good = await session(from, '/good')
  const starts = (async () => from(reads('/bad', { hangs: 'start' })))().catch((failure: Error) => failure.message)
  await Bun.sleep(50)
  expect(await good.step()).toEqual({ prepares: true })
  expect(await starts).toContain('its worker was stopped')
  expect(await good.back()).toMatchObject({ sum: 1 })
  await good.engine.end!()
}, 20_000)

test('ended while it is being started again, it leaves nothing', async () => {
  const from = await code(), one = await session(from, '/one')
  expect(await one.step({ hangs: true })).toEqual({ prepares: true })
  await one.engine.end!()
  expect(await one.step()).toBe('it has ended')
}, 20_000)

test('one that carries nothing is started again on its variables as its session has them, and not on those it began with', async () => {
  await place.write('saying.ts', `export const engine = async started => ({
    compute: (to, read) => {
      const { parameters: { adds, hangs }, variables: { sum = 0 } } = read.component(read.engine)
      if (hangs) while (true) {}
      return { variables: { [read.engine]: { sum: sum + adds, began: started.component(started.engine).variables.sum ?? 0 } } }
    },
  })`)
  const one = await session(codeInOneWorker(pathToFileURL(join(place.folder, 'saying.ts')).href, 0.4, undefined, 3), '/one')
  await one.step({ adds: 5 }); expect(await one.step({ adds: 7 })).toEqual({ sum: 12, began: 0 })
  expect(await one.step({ hangs: true })).toEqual({ prepares: true })
  expect(await one.back()).toMatchObject({ sum: 13, began: 12 })
  await one.engine.end!()
}, 20_000)

test('two kinds of code can have one worker between them: one that hangs is ended with the other in it, and both are started again', async () => {
  await place.write('adding.ts', ADDING); await place.write('more.ts', ADDING)
  const room: Room = {}, of = (file: string) => codeInOneWorker(pathToFileURL(join(place.folder, file)).href, 0.4, undefined, 3, room)
  const adding = of('adding.ts'), more = of('more.ts'), bad = await session(adding, '/bad'), good = await session(more, '/good')
  expect([isForAll(adding), isForAll(more), adding.room === more.room]).toEqual([true, true, true])
  const { worker } = room.now!
  await good.step({ adds: 5 }); await good.engine.carries!(reads('/good', {}))
  expect(await Promise.all([bad.step({ hangs: true }), good.step()])).toEqual([{ prepares: true }, { prepares: true }])
  expect([await good.back(), await bad.back()]).toMatchObject([{ sum: 6 }, { sum: 1 }])
  expect(room.now!.worker).not.toBe(worker)
  await Promise.all([bad.engine.end!(), good.engine.end!()])
}, 20_000)

test('the sea, the fires, the weather and the railway are in one worker, and the traffic is in its own', async () => {
  const code = await engineCodeIn(join(REAL, 'engines'), SERVER_LIMITS, () => {}, onFiles({ folders: [], has: 1, held: 1, letGo: 1, tell: () => {} }), ownProgramsIn(SERVER_LIMITS, () => 0))
  const together = Object.entries(code).filter(([, one]) => isInWorker(one) && one.room !== undefined).map(([name]) => name).sort()
  expect(together).toEqual(['fire', 'rail', 'sea', 'weather'])
  expect(new Set(together.map(name => (code[name] as InWorker).room)).size).toBe(1)
  expect([isForAll(code.traffic), (code.traffic as InWorker).room]).toEqual([true, undefined])
})
