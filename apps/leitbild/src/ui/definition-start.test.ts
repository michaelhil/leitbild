import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import {
  createStartRunner, LONG_START_MS, LONG_START_TEXT, STILL_STARTING_MS, STILL_STARTING_TEXT, startAnnouncement, startStepStatus, startSteps, type StartScheduler, type StartState, type StartTarget,
} from './definition-start.ts'
import { CAPACITY_TEXT } from './error-text.ts'
import { fakeFetch, hostError, json } from './host-fetch-fake.test-support.ts'
import { revision, scene, startCapability, WS } from './workspace-page.test-support.ts'

const definitionsPath = `/api/workspaces/${WS}/definitions?moduleId=world`
const capabilitiesPath = `/api/workspaces/${WS}/capabilities?moduleId=world`
const invokePath = `/api/workspaces/${WS}/capabilities/world.prepared-scene.start/invoke`
const ready = [{ moduleId: 'world', status: 'ready' }]
const target: StartTarget = { key: 'row:supply-run', workspaceId: WS, definition: { moduleId: 'world', type: 'world.prepared-scene', id: 'supply-run' } }
const sceneRef = { workspaceId: WS, moduleId: 'world', type: 'world.scene', id: 'scene-1' }
const otherWorkspace = '0b4b9a52-2f7e-4c1a-9d3e-00000000000b'
const started = () => json({ result: {}, createdResources: [sceneRef] }, 201)

const fakeScheduler = () => {
  let now = 0
  let next = 0
  const pending = new Map<number, { at: number; callback: () => void }>()
  const scheduler: StartScheduler = {
    setTimeout: (callback, ms) => { pending.set(++next, { at: now + ms, callback }); return next },
    clearTimeout: handle => { pending.delete(handle as number) },
  }
  const advance = (ms: number) => {
    now += ms
    for (const [handle, timer] of [...pending].sort((left, right) => left[1].at - right[1].at)) {
      if (timer.at <= now) { pending.delete(handle); timer.callback() }
    }
  }
  return { scheduler, advance, pending }
}

const catalogHost = (definitions = [scene('supply-run', { currentRevisionId: revision('c') })], capabilities = [startCapability]) =>
  fakeFetch()
    .on('GET', definitionsPath, json({ workspaceId: WS, modules: ready, definitions }))
    .on('GET', capabilitiesPath, json({ workspaceId: WS, modules: ready, capabilities }))

const moduleStart = (moduleId: string, type: string, result: Response) => {
  const definition = { moduleId, type, id: 'definition-1' }
  const capability = { ...startCapability, id: `${type}.start`, moduleId, scope: { kind: 'definition', definitionType: type } }
  const modules = [{ moduleId, status: 'ready' }]
  const host = fakeFetch()
    .on('GET', `/api/workspaces/${WS}/definitions?moduleId=${moduleId}`, json({
      workspaceId: WS, modules, definitions: [{
        ...scene('supply-run'),
        ref: { ...definition, workspaceId: WS },
        capabilityIds: [capability.id],
        primaryCapabilityId: capability.id,
      }],
    }))
    .on('GET', `/api/workspaces/${WS}/capabilities?moduleId=${moduleId}`, json({ workspaceId: WS, modules, capabilities: [capability] }))
    .on('POST', `/api/workspaces/${WS}/capabilities/${capability.id}/invoke`, result)
  return createStartRunner({ fetch: host.fetch }).start({ ...target, definition })
}
const agentsStart = (type: string, result: Response) => moduleStart('agents', type, result)

const quietConsole = () => {
  const error = console.error
  beforeEach(() => { console.error = () => {} })
  afterEach(() => { console.error = error })
}

describe('steps', () => {
  test('one step per real Host call, worded for the Module', () => {
    expect(startSteps('world').map(step => step.label)).toEqual(['Checking the scene', 'Starting the simulation', 'Opening'])
    expect(startSteps('agents').map(step => step.label)).toEqual(['Checking the definition', 'Creating the conversation', 'Opening'])
    expect(startStepStatus('world', 'starting')).toBe('Starting the simulation…')
  })

  test('one status sentence per step; the slow states replace it; nothing while idle or failed', () => {
    const busy = { phase: 'busy', key: 'k', moduleId: 'world', step: 'checking', slow: 'none' } as const
    expect(startAnnouncement(busy)).toBe('Checking the scene…')
    expect(startAnnouncement({ ...busy, slow: 'still' })).toBe(STILL_STARTING_TEXT)
    expect(startAnnouncement({ ...busy, slow: 'long' })).toBe(LONG_START_TEXT)
    expect(startAnnouncement({ phase: 'idle' })).toBe('')
    expect(startAnnouncement({ phase: 'failed', key: 'k', moduleId: 'world', step: 'starting', text: 'x', action: 'try-again' })).toBe('')
  })
})

describe('starting a scene from the Workspace page', () => {
  quietConsole()

  test('re-reads the Definition, invokes its declared primary Capability with the current revision, and opens the scene', async () => {
    const host = catalogHost().on('POST', invokePath, started())
    const runner = createStartRunner({ fetch: host.fetch, scheduler: fakeScheduler().scheduler })
    const seen: string[] = []
    runner.subscribe(state => { if (state.phase === 'busy') seen.push(state.step) })
    const result = await runner.start(target)
    expect(result).toEqual({ destination: `/workspaces/${WS}?world=scene-1` })
    expect(seen).toEqual(['checking', 'starting', 'opening'])
    expect(host.calls.map(call => `${call.method} ${call.path}`)).toEqual([`GET ${definitionsPath}`, `GET ${capabilitiesPath}`, `POST ${invokePath}`])
    expect(host.calls[2]?.body).toEqual({
      definition: { workspaceId: WS, moduleId: 'world', type: 'world.prepared-scene', id: 'supply-run', revisionId: revision('c') },
      input: {}, actor: { kind: 'human' },
    })
  })

  test('a featured demo starts its featured revision, also when this Workspace edited it', async () => {
    const host = catalogHost().on('POST', invokePath, started())
    const runner = createStartRunner({ fetch: host.fetch, scheduler: fakeScheduler().scheduler })
    expect(await runner.start({ ...target, featured: true, revisionId: revision('a') })).toEqual({ destination: `/workspaces/${WS}?world=scene-1` })
    expect((host.calls[2]?.body as { definition: { revisionId: string } }).definition.revisionId).toBe(revision('a'))
  })

  test('a created conversation opens in the Agents pane', async () => {
    const receipt = json({
      result: {}, createdResources: [{ workspaceId: WS, moduleId: 'agents', type: 'agents.room', id: 'room-1' }],
    }, 201)
    expect(await agentsStart('agents.room-definition', receipt)).toEqual({ destination: `/workspaces/${WS}?agents=room-1` })
  })

  test('a plan Definition opens the created plan in Planning, and must identify exactly one plan', async () => {
    const plan = { workspaceId: WS, moduleId: 'planning', type: 'planning.plan', id: 'plan-1' }
    expect(await moduleStart('planning', 'planning.plan-definition', json({ result: {}, createdResources: [plan] }, 201))).toEqual({ destination: `/workspaces/${WS}?planning=plan-1` })
    expect(startSteps('planning').map(step => step.label)).toEqual(['Checking the definition', 'Creating the plan', 'Opening'])
    expect(await moduleStart('planning', 'planning.plan-definition', json({ result: {} }, 201))).toBeNull()
  })

  test('a generic Definition may succeed without creating something to open', async () => {
    expect(await agentsStart('agents.custom-definition', json({ result: {} }))).toEqual({ destination: null })
  })

  test('only one start runs at a time', async () => {
    let release: () => void = () => {}
    const host = catalogHost().on('POST', invokePath, () => new Promise<Response>(resolve => {
      release = () => resolve(started())
    }))
    const runner = createStartRunner({ fetch: host.fetch, scheduler: fakeScheduler().scheduler })
    const first = runner.start(target)
    expect(await runner.start({ ...target, key: 'row:other' })).toBeNull()
    await Bun.sleep(0)
    release()
    expect(await first).toEqual({ destination: `/workspaces/${WS}?world=scene-1` })
    expect(host.calls.filter(call => call.method === 'POST')).toHaveLength(1)
  })

  test('says when it is slow, at 8 s and at 30 s, and stops the timers when done', async () => {
    let release: () => void = () => {}
    const host = catalogHost().on('POST', invokePath, () => new Promise<Response>(resolve => {
      release = () => resolve(started())
    }))
    const clock = fakeScheduler()
    const runner = createStartRunner({ fetch: host.fetch, scheduler: clock.scheduler })
    const pending = runner.start(target)
    await Bun.sleep(0)
    clock.advance(STILL_STARTING_MS)
    expect(runner.state()).toMatchObject({ phase: 'busy', step: 'starting', slow: 'still' })
    clock.advance(LONG_START_MS - STILL_STARTING_MS)
    expect(runner.state()).toMatchObject({ slow: 'long' })
    release()
    await pending
    expect(clock.pending.size).toBe(0)
  })

  test('stopping before dispatch leaves no unknown outcome', async () => {
    const host = catalogHost()
    const runner = createStartRunner({ fetch: host.fetch, scheduler: fakeScheduler().scheduler })
    runner.subscribe(state => {
      if (state.phase === 'busy' && state.step === 'starting') runner.cancel()
    })
    expect(await runner.start(target)).toBeNull()
    expect(runner.state()).toEqual({ phase: 'idle' })
    expect(host.calls.filter(call => call.method === 'POST')).toHaveLength(0)
  })

  test('stopping after dispatch warns to check and ignores a late receipt', async () => {
    let release: () => void = () => {}
    const host = catalogHost().on('POST', invokePath, () => new Promise<Response>(resolve => {
      release = () => resolve(started())
    }))
    const runner = createStartRunner({ fetch: host.fetch, scheduler: fakeScheduler().scheduler })
    const pending = runner.start(target)
    await Bun.sleep(0)
    runner.cancel()
    expect(runner.state()).toMatchObject({ phase: 'failed', step: 'starting', action: 'check' })
    release()
    expect(await pending).toBeNull()
    expect(runner.state()).toMatchObject({ phase: 'failed', step: 'starting', action: 'check' })
    expect(await runner.retry()).toBeNull()
    expect(host.calls.filter(call => call.method === 'POST')).toHaveLength(1)
  })
})

describe('start failures are explicit', () => {
  quietConsole()
  const failed = (runner: { state(): StartState }) => runner.state() as Extract<StartState, { phase: 'failed' }>

  test('a Definition gone from this Workspace', async () => {
    const runner = createStartRunner({ fetch: catalogHost([]).fetch })
    expect(await runner.start(target)).toBeNull()
    expect(failed(runner)).toMatchObject({ key: 'row:supply-run', step: 'checking', text: 'This scene is no longer in this Workspace.', action: 'check' })
    await runner.start({ ...target, featured: true })
    expect(failed(runner).text).toBe('This demo is not available in this Workspace right now.')
  })

  test('a missing or invalid primary Capability is an error, never a no-op', async () => {
    const missing = createStartRunner({ fetch: catalogHost(undefined, []).fetch })
    await missing.start(target)
    expect(failed(missing)).toMatchObject({ text: 'This scene cannot be started right now.', action: 'try-again' })
    const invalid = createStartRunner({ fetch: catalogHost(undefined, [{ ...startCapability, risk: 'destructive' }]).fetch })
    await invalid.start(target)
    expect(failed(invalid).text).toBe('This scene cannot be started right now.')
  })

  test('a failed Module outcome in the catalogue', async () => {
    const host = fakeFetch()
      .on('GET', definitionsPath, json({ workspaceId: WS, modules: [{ moduleId: 'world', status: 'failed', failure: { code: 'module_unavailable', message: 'World did not answer', retryable: true } }], definitions: [] }))
      .on('GET', capabilitiesPath, json({ workspaceId: WS, modules: ready, capabilities: [startCapability] }))
    const runner = createStartRunner({ fetch: host.fetch })
    await runner.start(target)
    expect(failed(runner)).toMatchObject({ text: 'Part of Leitbild is not responding right now. Try again in a moment.', action: 'try-again' })
  })

  test('an unknown outcome is never retried blindly', async () => {
    const runner = createStartRunner({ fetch: catalogHost().on('POST', invokePath, hostError(504, 'module_outcome_unknown', 'lost')).fetch })
    await runner.start(target)
    expect(failed(runner)).toMatchObject({ step: 'starting', action: 'check', text: 'The simulation may have started. Check Continue on this page before starting it again.' })
  })

  test('a transport failure during the catalog read still allows retry', async () => {
    const host = catalogHost().on('GET', definitionsPath, () => { throw new TypeError('Failed to fetch') })
    const runner = createStartRunner({ fetch: host.fetch })
    expect(await runner.start(target)).toBeNull()
    expect(failed(runner)).toMatchObject({ step: 'checking', action: 'try-again' })
    expect(host.calls.filter(call => call.method === 'POST')).toHaveLength(0)
  })

  test('an invalid requested revision is refused before dispatch', async () => {
    const host = catalogHost()
    const runner = createStartRunner({ fetch: host.fetch })
    expect(await runner.start({ ...target, revisionId: 'not a revision' })).toBeNull()
    expect(failed(runner)).toMatchObject({ action: 'try-again', text: 'The selected Definition revision is invalid.' })
    expect(host.calls.filter(call => call.method === 'POST')).toHaveLength(0)
  })

  test.each([
    ['lost browser reply', () => { throw new TypeError('Failed to fetch') }],
    ['invalid Module receipt', () => hostError(502, 'module_contract_invalid', 'Invalid receipt')],
    ['Host internal error', () => hostError(500, 'internal_error', 'Internal Workspace Host error')],
    ['unexplained proxy failure', () => new Response('unavailable', { status: 503 })],
    ['invalid JSON', () => new Response('truncated', { status: 201 })],
    ['missing scene', () => json({ result: {} }, 201)],
    ['wrong Workspace', () => json({ result: {}, createdResources: [{ ...sceneRef, workspaceId: otherWorkspace }] }, 201)],
    ['ambiguous scene', () => json({ result: {}, createdResources: [sceneRef, { ...sceneRef, id: 'scene-2' }] }, 201)],
  ] as const)('%s after dispatch asks to check without another POST', async (_label, answer) => {
    const host = catalogHost().on('POST', invokePath, answer)
    const runner = createStartRunner({ fetch: host.fetch })
    expect(await runner.start(target)).toBeNull()
    expect(failed(runner)).toMatchObject({ step: 'starting', action: 'check' })
    expect(await runner.retry()).toBeNull()
    expect(host.calls.filter(call => call.method === 'POST')).toHaveLength(1)
  })

  test('capacity asks to wait; other refusals keep their plain text and Try again restarts from the check', async () => {
    const busy = createStartRunner({ fetch: catalogHost().on('POST', invokePath, hostError(503, 'workspace_capacity_exceeded', 'full')).fetch })
    await busy.start(target)
    expect(failed(busy)).toMatchObject({ text: CAPACITY_TEXT, action: 'wait' })

    const host = catalogHost().on('POST', invokePath,
      hostError(409, 'run_limit', 'This Workspace already runs eight simulations.'),
      json({ result: {}, createdResources: [{ workspaceId: WS, moduleId: 'world', type: 'world.scene', id: 'scene-2' }] }, 201))
    const runner = createStartRunner({ fetch: host.fetch, scheduler: fakeScheduler().scheduler })
    await runner.start(target)
    expect(failed(runner)).toMatchObject({ text: 'This Workspace already runs eight simulations.', action: 'try-again' })
    expect(await runner.retry()).toEqual({ destination: `/workspaces/${WS}?world=scene-2` })
    expect(host.calls.map(call => call.method)).toEqual(['GET', 'GET', 'POST', 'GET', 'GET', 'POST'])
    runner.dismiss()
  })
})
