// Every fault of a refusal, whole: each stage that refuses a scene (the reader, the form's faults, what World does not read
// yet, who plays what, what a thing lacks, the plugins' configurations) refuses with all it found, each at its place with
// its code, uncut, and sceneFaultsOf reads them back. A door's message stays within the envelope; the list is whole.
import { describe, expect, test } from 'bun:test'
import { worldPlugins } from '../src/app-assembly.ts'
import { ERROR_MESSAGE_MAX, apiError, issuesReason } from '../src/core/api/responses.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { readGivenScene, sceneFaultsOf, sceneFormRefusal, storedSceneSchema, type SceneFault } from '../src/core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene } from '../src/scenes/definitions.ts'

const emergency = builtinScene('halden-emergency'), at = { lon: 11.4, lat: 59.1 }
const many = 7
const each = <T>(made: (index: number) => readonly [string, T]): Record<string, T> => Object.fromEntries(Array.from({ length: many }, (_, index) => made(index)))
const withParts = (parts: object) => ({ parts: { ...emergency.arranged.parts, ...parts } })

/** The faults a scene is refused with, read as World reads and compiles it; [] when it begins. */
const faultsOf = async (arranged: object, told: object = { version: 0 }): Promise<ReadonlyArray<SceneFault>> => {
  const read = storedSceneSchema.safeParse({ arranged: { ...emergency.arranged, ...arranged }, told })
  if (!read.success) return sceneFaultsOf(read.error)!
  try { await compileScene(read.data, worldPlugins, { routing: createDirectRoutingAdapter() }); return [] }
  catch (error) { return sceneFaultsOf(error) ?? [] }
}

describe('each stage refuses with every fault it finds, each with its code', () => {
  for (const [stage, arranged, told, code, text] of [
    ['the reader', withParts(each(i => [`-x${i}`, { is: 'call', at }])), undefined, 'bad-name', (i: number) => `parts: "-x${i}" is not a name`],
    ['the form', withParts(each(i => [`x${i}`, { is: `carpet-${i}`, at }])), undefined, 'no-such-component', (i: number) => `parts.x${i}: "carpet-${i}" is neither a component`],
    ['what World does not read yet', withParts(each(i => [`x${i}`, { is: 'call', label: 'X', at: { ...at, turn: 9 }, set: { icon: 'flag' } }])), undefined, 'not-read', (i: number) => `parts.x${i}.at.turn: World does nothing with it yet`],
    ['who plays what', withParts(each(i => [`x${i}`, { is: 'door', label: 'X', at }])), undefined, 'not-played', (i: number) => `parts.x${i}: no plugin here plays door`],
    ['what a thing lacks', withParts(each(i => [`x${i}`, { is: 'call', label: 'X' }])), undefined, 'needs', (i: number) => `parts.x${i}: it needs icon, at { lon, lat }`],
    ['the plugins taking part', {}, { ...emergency.told, version: 0, records: each(i => [`ghost-${i}`, { profileId: 'p' }]) }, 'no-plugin', (i: number) => `told.records.ghost-${i}: there is no plugin ghost-${i} here`],
  ] as const) {
    test(stage, async () => {
      const found = await faultsOf(arranged, told)
      expect(found).toHaveLength(many)
      found.forEach((fault, index) => { expect(fault.code).toBe(code); expect(fault.text).toStartWith(text(index)) })
    })
  }

  test("the plugins' configurations: every plugin's issues at once, each with the code it carries", async () => {
    const priorities = Array.from({ length: many }, (_, index) => ({ id: `P${index}`, label: 'P', code: 'P' }))
    const found = await faultsOf({ conditions: { ...emergency.arranged.conditions, priorities } })
    const repeated = found.filter(fault => fault.code === 'duplicate_code')
    expect(repeated.map(fault => fault.text)).toEqual(priorities.slice(1).map((_, index) => `conditions.priorities.${index + 1}.code: duplicate_code: Priority code "P" appears more than once`))
    expect(found.filter(fault => fault.code === 'unknown_priority').length).toBeGreaterThan(5)
  })

  test('a scene with things of two sites is refused once for each thing this one does not play', async () => {
    const found = await faultsOf(withParts({ ...each(i => [`door-${i}`, { is: 'door', label: 'X', at }]), ...each(i => [`call-${i}`, { is: 'call', label: 'X', at, set: { icon: 'flag' } }]) }))
    expect(found.map(fault => fault.text)).toEqual(Array.from({ length: many }, (_, index) => `parts.door-${index}: no plugin here plays door`))
  })
})

test('a refusal keeps its message: the texts joined, as before; one sentence is one fault without a code', () => {
  const refused = sceneFormRefusal([{ text: 'a: one', code: 'x' }, { text: 'b: two' }])
  expect(refused.message).toBe('a: one; b: two')
  expect(sceneFaultsOf(refused)).toEqual([{ text: 'a: one', code: 'x' }, { text: 'b: two' }])
  expect(sceneFaultsOf(sceneFormRefusal('c: three'))).toEqual([{ text: 'c: three' }])
  expect(sceneFaultsOf(new Error('another'))).toBeNull()
})

test('a scene given at a door is refused with every fault of its own words and of the reader', () => {
  let refused: unknown
  try { readGivenScene({ arranged: { ...emergency.arranged, from: { scene: 'x' }, parts: { ...emergency.arranged.parts, ...each(i => [`-y${i}`, { is: 'call' }]) } }, told: { version: 3 }, extra: 1 }) }
  catch (error) { refused = error }
  const codes = sceneFaultsOf(refused)!.map(fault => fault.code)
  expect(codes.slice(0, 3)).toEqual(['unknown-key', 'version', 'from'])
  expect(codes.filter(code => code === 'bad-name')).toHaveLength(many)
})

test('faults are never cut: a long list is whole in the refusal, and only a door message is cut within the envelope', async () => {
  const long = 'x'.repeat(400), found = await faultsOf(withParts(each(i => [`x${i}`, { is: `carpet-${long}-${i}`, at }])))
  expect(found).toHaveLength(many)
  expect(found.map(fault => fault.text).join('; ').length).toBeGreaterThan(ERROR_MESSAGE_MAX)
  for (const fault of found) expect(fault.text).toContain(long)
  const reason = issuesReason(found.map((fault, index) => ({ path: `parts.x${index}`, message: fault.text })))
  expect(reason.split('; parts.x')).toHaveLength(many)
  const answered = await apiError(422, 'faults', reason, { faults: found }).json() as { error: { message: string; details: { faults: unknown[] } } }
  expect(answered.error.message.length).toBeLessThanOrEqual(ERROR_MESSAGE_MAX)
  expect(answered.error.details.faults).toEqual([...found])
})
