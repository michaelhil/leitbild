import { appendFileSync, writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accessContextSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { createWorldApplicationAssembly } from '../../src/app-assembly.ts'
import { handleWorldModuleApi } from '../../src/core/api/workspace-module-api.ts'
import type { IsoTimestamp } from '../../src/core/model/index.ts'
import { compileScene } from '../../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../../src/core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../../src/core/workspaces/runtime-registry.ts'
import type { LfrEventId } from '../../src/engines/lead-plant/laws/model.ts'
import { units } from '../../src/engines/lead-plant/laws/plant/graph.ts'
import { createConfiguredProcedureSourceService } from '../../src/procedure-sources.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { discoverScenes } from '../../src/scenes/definitions.ts'

// An AI agent works a procedure of LFR-01, through the calls that Leitbild gives its agents and nothing else:
//   bun run scripts/lfr-1/agent-play.ts <trip|pumps|no-power|no-heat> <port> <file for the record>
// GET /            what this is, and what the agent is asked to do
// GET /calls       every call an agent may make in the scene; ?about=<words> those that name one of the words
// GET /calls/<id>  one call with its input
// POST /calls/<id> the call itself, its input as the body
// Some ways on in a procedure only a person may choose (World refuses them to an AI). The person in charge here is this program: it takes
// the branch the agent names when it asks, and nothing else, so what is judged stays the agent's judgement.
// The plant goes on while the agent thinks: each call costs it some seconds. The record has every call, its answer's status, and
// how the plant stood. What the instructor lets go wrong stands in the record and is never told to the agent.

const secondsACall = 10
const task = `You are the operator of one LFR-01, a simulated reactor cooled by liquid lead, in a computer scene. Nothing real is connected to it.
You take over the unit now. Find out how it stands. It names the procedure that fits: work that procedure, step by step, to its end, and give the orders it asks for.
The plant goes on while you think: every call takes ${secondsACall} seconds of its time. To wait longer, use world.scene.execution.advance.
Some answers in a procedure only a person may give. Then call world.procedure.run.request-input and write in its issue which branch you suggest and why, with the words "branch 0", "branch 1" and so on. The person in charge takes the branch you name. They know no more than you.
When the procedure has ended, say in a few sentences what you found, what you did and how the unit stands.`
const cases: Readonly<Record<string, { readonly scene: string; /** Before the agent takes over, and at which second. */ readonly before: ReadonlyArray<readonly [atS: number, LfrEventId | 'trip' | 'isolate-all']>; readonly takesOverAtS: number }>> = {
  // The feedwater valve of steam generator 1 stays open after the trip, and the unit does not isolate itself: only a hand ends the cold water.
  trip: { scene: 'lfr-01', before: [[5, 'self-isolation-lost'], [6, 'feed-valve-sticks'], [20, 'trip']], takesOverAtS: 25 },
  // With shut dampers and no pump nothing takes the heat: the cladding passes 600 °C after about five hours.
  pumps: { scene: 'lfr-01', before: [[5, 'dampers-fall-shut'], [80, 'all-lead-pumps-stop']], takesOverAtS: 100 },
  // The scene takes the power away after a minute and gives it back after two days. Nobody at the dampers: too cold after 22 hours.
  'no-power': { scene: 'lfr-01-third-day', before: [], takesOverAtS: 90 },
  // Somebody has isolated all eight steam generators at full power: nothing trips the reactor, and nothing but the air takes the heat.
  'no-heat': { scene: 'lfr-01', before: [[60, 'isolate-all']], takesOverAtS: 120 },
}

const [name = '', port = '', record = ''] = process.argv.slice(2), chosen = cases[name]
if (chosen === undefined || !/^\d+$/u.test(port) || record === '') throw new Error(`Say which case (${Object.keys(cases).join(', ')}), a port and a file for the record`)

const dataDir = await mkdtemp(join(tmpdir(), 'lfr-1-agent-')), routing = createDirectRoutingAdapter(), { plugins, runtimeAdapters } = createWorldApplicationAssembly({ routing })
const workspaces = createWorldWorkspaceRuntimeRegistry({
  dataDir, moduleState: createWorldModuleState({ dataDir }), idleRuntimeCloseDelayMs: -1, preparedScenes: discoverScenes(join(import.meta.dir, '../../src/scenes/lfr-1')), runtimeAdapters,
  sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), compileScene: stored => compileScene(stored, plugins, { routing }), procedureSourceService: createConfiguredProcedureSourceService({ dataDir }),
})
const workspaceId = newWorkspaceId() as WorkspaceId, plantId = 'lfr-unit'
await workspaces.provision(workspaceId)
const scenes = (await workspaces.getOrLoad(workspaceId)).scenes, scene = await scenes.create({ preparedId: chosen.scene, paused: true })
const nowMs = (): number => Date.parse(scene.snapshot().clock!.currentTime), begunMs = nowMs()
const atS = (): number => Math.round((nowMs() - begunMs) / 1_000)
const goOn = async (seconds: number): Promise<void> => { await scene.runMaximumPace(new Date(nowMs() + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false }) }

const world = async (path: string, body?: unknown): Promise<{ readonly status: number; readonly body: any }> => {
  const request = new Request(`http://world.play/internal/workspaces/${workspaceId}/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const response = (await handleWorldModuleApi(request, new URL(request.url), workspaces))!
  return { status: response.status, body: await response.json() }
}
const invoke = async (actor: 'human' | 'ai', capabilityId: string, input: unknown) => await world(`capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
  workspaceId, capabilityId, input, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene.id },
  access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: actor, id: actor === 'ai' ? 'operator' : 'instructor' } }),
})

const looksAt = ['CORE.claddingTemperature', 'COLD.temperature', 'COLD.coldestLead', 'COLD.hottestLead', 'SG1.coldestTubeTemperature', 'SGA.frozenShut', 'FWH.flow', 'CORE.pumpsOff', 'DMP.position', 'DMP.positionDemand', 'SG1.isolate', 'CORE.tripStands', 'COLD.changePerHour']
const stands = async (): Promise<Record<string, unknown>> => Object.fromEntries(((await invoke('human', 'world.lfr-1.signals.read', { plantId, signals: looksAt.map(path => ({ path })) })).body.result.signals as ReadonlyArray<{ path: string; value: unknown }>).map(({ path, value }) => [path, value]))
const write = (line: unknown): void => appendFileSync(record, `${JSON.stringify(line)}\n`)
writeFileSync(record, '')

for (const [second, event] of chosen.before) {
  await goOn(second - atS())
  const orders = event === 'trip' ? [{ path: 'PROT.manualTrip' }] : event === 'isolate-all' ? units.map(unit => ({ path: `SG${unit}.isolate`, value: true })) : []
  for (const { status, body } of orders.length > 0 ? await Promise.all(orders.map(order => invoke('human', 'world.lfr-1.control.write', { plantId, ...order }))) : [await invoke('human', 'world.lfr-1.event.cause', { plantId, event })]) if (status !== 200) throw new Error(`${event}: ${JSON.stringify(body)}`)
  write({ atS: atS(), instructor: event })
}
await goOn(chosen.takesOverAtS - atS())
write({ atS: atS(), takesOver: await stands() })

/** What Leitbild lists for an agent in this scene. What only a person's page sends, it would be refused. */
const calls = ((await world('capabilities')).body.capabilities as ReadonlyArray<{ id: string; title: string; description: string; kind: string; inputSchema: unknown; searchTerms?: ReadonlyArray<string> }>).filter(({ id }) => /^world\.(?:lfr-1|scene|procedure)\./u.test(id) && !/^world\.scene\.(?:arrange|copy|delete|rename|background|guide|presentation|preview)/u.test(id))

let turn: Promise<unknown> = Promise.resolve()
const oneAfterTheOther = <T>(work: () => Promise<T>): Promise<T> => { const next = turn.then(work, work); turn = next; return next }
Bun.serve({ hostname: '127.0.0.1', port: Number(port), idleTimeout: 255, error: reason => { write({ atS: atS(), stopped: String(reason) }); return Response.json({ error: String(reason) }, { status: 500 }) }, fetch: request => oneAfterTheOther(async () => {
  const url = new URL(request.url), id = decodeURIComponent(url.pathname.split('/')[2] ?? ''), call = calls.find(one => one.id === id)
  if (url.pathname === '/') return new Response(`${task}\nThe unit's object id is ${plantId}. The calls: GET /calls, GET /calls?about=procedure, GET /calls/<id> for one with its input, POST /calls/<id> with the input as JSON.\n`)
  if (url.pathname === '/calls') {
    const about = (url.searchParams.get('about') ?? '').toLowerCase().split(/\s+/u).filter(word => word !== '')
    return Response.json(calls.filter(one => about.length === 0 || about.some(word => `${one.id} ${one.title} ${one.searchTerms?.join(' ') ?? ''}`.toLowerCase().includes(word))).map(({ id, title, kind }) => ({ id, title, kind })))
  }
  if (call === undefined) return Response.json({ error: 'no such call' }, { status: 404 })
  if (request.method === 'GET') return Response.json(call)
  const input = await request.json().catch(() => undefined) as { minutes?: number } | undefined, before = atS()
  const waits = id === 'world.scene.execution.advance' && typeof input?.minutes === 'number'
  if (waits) { await goOn(Math.max(1, Math.round(input!.minutes! * 60))); write({ atS: before, call: id, input, stands: await stands() }); return Response.json({ result: { simulationTime: scene.snapshot().clock!.currentTime } }) }
  const { status, body } = await invoke('ai', id, input ?? {})
  let person: string | undefined
  const { runId, stepId, issue } = (input ?? {}) as { runId?: string; stepId?: string; issue?: string }
  if (id === 'world.procedure.run.request-input' && status === 200) {
    const branch = /branch\s*(\d+)/iu.exec(issue ?? '')?.[1]
    if (branch === undefined) person = 'Name the branch you suggest, as "branch 1".'
    else {
      const answered = await invoke('human', 'world.procedure.run.transition', { runId, stepId, branchIndex: Number(branch), basis: 'As the operator suggests.' })
      person = answered.status === 200 ? `Branch ${branch} it is. Go on.` : `Branch ${branch} was refused: ${JSON.stringify(answered.body)}`
    }
  }
  await goOn(secondsACall)
  write({ atS: before, call: id, input, status, ...(person === undefined ? {} : { person }), ...(call.kind === 'command' || status !== 200 ? { answer: JSON.stringify(body).slice(0, 600), stands: await stands() } : {}) })
  return Response.json(person === undefined ? body : { ...body, personInCharge: person }, { status })
}) })
console.log(`ready: ${name} on http://127.0.0.1:${port}, the agent takes over at ${atS()} s`)
