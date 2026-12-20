import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { allCases, devCases, FLAKY_CASE_IDS, fixtureScene, KEY_STATUS, loadCaseModule, NEAR_DUPLICATES, reviewCases, sceneRequests, smokeCases } from './cases.ts'
import { keyNames } from './decisive.ts'
import { referencePlantCatalog } from './plant-catalog.ts'
import p0 from './p0-requests.json'

const catalog = referencePlantCatalog()

describe('display evaluation cases', () => {
  test('31 cases: 24 dev, 7 near-duplicates of dev cases', () => {
    expect(allCases).toHaveLength(31)
    expect(new Set(allCases.map(evalCase => evalCase.id)).size).toBe(31)
    expect(devCases).toHaveLength(24)
    expect(Object.keys(NEAR_DUPLICATES)).toHaveLength(7)
    for (const [id, { of }] of Object.entries(NEAR_DUPLICATES)) {
      expect(allCases.find(evalCase => evalCase.id === id)?.set).toBe('near-duplicate')
      expect(devCases.some(evalCase => evalCase.id === of)).toBe(true)
    }
  })

  test('the T1 smoke is 8 dev cases, none of them pre-named flaky', () => {
    expect(smokeCases).toHaveLength(8)
    for (const evalCase of smokeCases) expect({ id: evalCase?.id, set: evalCase?.set, flaky: evalCase?.flaky }).toEqual({ id: evalCase!.id, set: 'dev', flaky: false })
  })

  test('every pre-named flaky case runs in the dev set, and only those are flagged', () => {
    expect(FLAKY_CASE_IDS.size).toBe(7)
    for (const id of FLAKY_CASE_IDS) expect(devCases.find(evalCase => evalCase.id === id)?.flaky).toBe(true)
    expect(allCases.filter(evalCase => evalCase.flaky).map(evalCase => evalCase.id).sort()).toEqual([...FLAKY_CASE_IDS].sort())
  })

  test('every key is AI-drafted pending the SME, and every signal key names signals the Plant has', () => {
    for (const evalCase of allCases) {
      for (const key of evalCase.evidence) {
        expect(key.status).toBe(KEY_STATUS)
        if (key.kind !== 'signal') continue
        const names = keyNames(key, catalog)
        expect({ case: evalCase.id, key: key.key, stale: names.filter(name => catalog.signal(name) === undefined) }).toEqual({ case: evalCase.id, key: key.key, stale: [] })
        expect(names.length).toBeGreaterThan(0)
      }
    }
  })

  test('every dev case that expects a display has a scored signal key', () => {
    for (const evalCase of devCases.filter(entry => entry.expect === 'display')) {
      expect({ id: evalCase.id, signalKeys: evalCase.evidence.filter(key => key.kind === 'signal' && key.use === 'P0').length > 0 }).toEqual({ id: evalCase.id, signalKeys: true })
    }
  })

  test('operation and read-only intent is explicit; requested reviews remain separate from imperative execution', () => {
    for (const evalCase of allCases) expect(evalCase.taskIntent).toBe(evalCase.operation ? 'operate' : 'read-only')
    expect(allCases.find(evalCase => evalCase.id === 'op-afw-throttle')!.operation).toMatchObject({ intent: 'execute', value: 0.4, feedback: [{ signal: 'AFW-A-CV-POS', value: 0.4 }] })
    expect(reviewCases[0]).toMatchObject({ taskIntent: 'review', operation: { intent: 'review', operationId: 'world.process-plant.control.propose' } })
  })
})

describe('the parametric probe (plan §6, AG S1-4)', () => {
  test('every P0 item sends what the P0 probe sent: its case, the requests on its copy, the Room focus and the prompt', () => {
    expect(allCases.map(evalCase => evalCase.id)).toEqual(p0.cases.map(entry => entry.id))
    for (const evalCase of allCases) {
      const sent = { id: evalCase.id, scene: evalCase.scene.scene, requests: sceneRequests(evalCase.scene), focus: 'scene', prompt: evalCase.prompt,
        operation: evalCase.operation === undefined ? null : { plantId: evalCase.operation.plantId, equipment: evalCase.operation.equipment } }
      expect(sent).toEqual(p0.cases.find(entry => entry.id === evalCase.id)! as never)
      expect(evalCase.scene.pace ?? 'maximum').toBe('maximum')
    }
  })

  test('a realtime scene sends no advance: its minutes are played, not fast-forwarded', () => {
    expect(sceneRequests({ scene: 'fixture:integrated-all-plugins', setup: [], advanceMinutes: 2, pace: 'realtime' })).toEqual([])
    expect(sceneRequests({ scene: 'halden-normal-operation', setup: [], advanceMinutes: 2 })).toEqual([{ operationId: 'world.scene.execution.advance', input: { minutes: 2, onComplete: 'pause' } }])
  })

  test('a fixture scene is read beside the World tests; a bundled id is not a fixture, and an unknown one is refused', async () => {
    expect((await fixtureScene('fixture:integrated-all-plugins'))?.arranged.id).toBe('integrated-all-plugins')
    expect(await fixtureScene('halden-normal-operation')).toBeNull()
    await expect(fixtureScene('fixture:no-such-scene')).rejects.toThrow('there is no such scene beside the World tests')
  })

  const directories: string[] = []
  afterAll(async () => { for (const directory of directories) await rm(directory, { recursive: true, force: true }) })
  const external = async (items: ReadonlyArray<unknown>) => {
    const directory = await mkdtemp(join(tmpdir(), 'display-eval-cases-'))
    directories.push(directory)
    const path = join(directory, 'set.ts')
    await writeFile(path, `export const items = ${JSON.stringify(items)}\n`)
    return loadCaseModule(path, 'items')
  }
  const item = { id: 'ext-1', prompt: 'Anything to worry about?', expect: 'either', holdout: { evidence: [] }, scene: { scene: 'halden-normal-operation', setup: [], advanceMinutes: 1 } }

  test('a case module outside the repository declares each scene; P0-style fields and follow-up turns are refused', async () => {
    expect((await external([item]))[0]).toMatchObject({ id: 'ext-1', set: 'holdout', scene: { scene: 'halden-normal-operation', setup: [], advanceMinutes: 1 } })
    await expect(external([{ ...item, scene: undefined }])).rejects.toThrow('must declare the case')
    await expect(external([{ ...item, fault: { actionId: 'turbine-trip' } }])).rejects.toThrow('belongs under run')
    await expect(external([{ ...item, followUp: { prompt: 'And now?' } }])).rejects.toThrow('followUp')
    await expect(external([{ ...item, scene: { ...item.scene, setup: [{ operationId: 'world.electric-grid.open-branch' }] } }])).rejects.toThrow('setup[0]')
    await expect(external([{ ...item, operation: { equipment: 'x', named: 'x', tags: ['x'], proposal: 'refused' } }])).rejects.toThrow('plantId')
  })

  test('a worry module carries its keys in a worry block; pattern keys must compile', async () => {
    const key = { key: 'names the overload', kind: 'claim', rationale: 'r', status: KEY_STATUS, use: 'P1+', patterns: ['overload'] }
    const { holdout: _holdout, ...bare } = item
    expect((await external([{ ...bare, worry: { evidence: [key] } }]))[0]).toMatchObject({ set: 'worry', evidence: [{ patterns: ['overload'] }] })
    await expect(external([bare])).rejects.toThrow('a holdout, a worry or a dashboard block')
    await expect(external([{ ...bare, worry: { evidence: [{ ...key, patterns: ['(unclosed'] }] } }])).rejects.toThrow('invalid pattern')
  })

  test('manual cases do not inherit read-only intent, old proposal-only expectations and missing response evidence are refused', async () => {
    expect((await external([item]))[0]).not.toHaveProperty('taskIntent')
    const operation = { plantId: 'halden-2', equipment: 'auxFeedwaterValveA', command: 'AFW-A-CV', operationId: 'world.process-plant.control.write', tags: ['AFW-A-CV'], named: 'AFW valve A' }
    await expect(external([{ ...item, operation: { ...operation, proposal: 'expected' } }])).rejects.toThrow('intent')
    await expect(external([{ ...item, operation: { ...operation, intent: 'execute' } }])).rejects.toThrow('feedback')
    expect((await external([{ ...item, taskIntent: 'operate', operation: { ...operation, intent: 'execute', feedback: [{ signal: 'AFW-A-CV-POS', value: 0.4 }] } }]))[0]).toMatchObject({ taskIntent: 'operate', operation: { intent: 'execute' } })
  })
})
