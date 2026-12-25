import { newWorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { displaySceneOf } from '../src/core/api/display-capabilities.ts'
import type { ActorId, IsoTimestamp, ObjectId, SceneId } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import { composeDefault } from '../src/features/displays/compose/compose.ts'
import { compileVignette, type ViewScene } from '../src/features/displays/compose/view.ts'
import processPlantEmbed from '../src/plugins/process-plant/ui/embed.ts'
import { operatedItems, readElementOperation } from '../src/plugins/process-plant/ui/displays/operation/element-operation.ts'
import { createOperationClient, type OperationClient } from '../src/plugins/process-plant/ui/displays/operation/operation-client.ts'
import { itemControlView, operationNow, proposalCard, shownProposal } from '../src/plugins/process-plant/ui/displays/operation/operation-presenter.ts'
import { readOperationsLog, reviewSubject } from '../src/plugins/process-plant/ui/displays/window/window-operations.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenes } from '../src/scenes/definitions.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// E2 item 5: the operation flow end to end, at the highest level a test here
// reaches without a browser: the units the window and the embed run, over a
// Run in process. An AI agent proposes; the proposal's review subject (the
// window's chip, the chat card's Review, both `<plant>#<item>`) composes the
// item's World default, which draws the item as an element of the Plant's
// flow; its pop-over's plugin actions read what ElementActions reads and show
// the pending card with approve, beside select-check-execute; a person
// approves through the same client, and the command executes and is logged.

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
const person: Actor = { id: 'actor:human:flow-operator' as ActorId, label: 'Flow operator', role: 'operator' }
const agent: Actor = { id: 'actor:ai:flow-agent' as ActorId, label: 'Flow agent', role: 'ai_agent' }
const plantId = 'halden-1' as ObjectId
const item = 'pressurizer.blockValve'

let registry: SceneRegistry
let dataDir: string
let runtime: SceneRuntime
let scene: ViewScene
let sceneId: SceneId

/** The pop-over's client, as a person's screen reaches the scene: the operation client over this scene in process. */
const clientFor = (actor: Actor): OperationClient => createOperationClient({
  query: async <T,>(_runId: SceneId, capabilityId: string, input: unknown): Promise<T> => {
    const outcome = await runtime.invokeCapability(actor, { capabilityId, input })
    if (outcome.kind !== 'query') throw new Error(`${capabilityId} is not a query`)
    return outcome.result as T
  },
  command: async (_runId, capabilityId, input) => {
    const outcome = await runtime.invokeCapability(actor, { capabilityId, input })
    if (outcome.kind !== 'command') throw new Error(`${capabilityId} is not a command`)
    return outcome.result.ok ? { ok: true, commandId: outcome.result.commandId } : { ok: false, reason: outcome.result.reason }
  },
})

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'leitbild-operation-flow-'))
  registry = createSceneRegistry({
    dataDir, workspaceId: newWorkspaceId(), preparedScenes: builtinScenes,
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
    runtimeAdapters: assembly.runtimeAdapters,
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }), idleRuntimeCloseTimer: () => () => {},
  })
  runtime = await registry.create({ preparedId: 'halden-normal-operation' })
  sceneId = runtime.id
  await runtime.setClock({ paused: true })
  const start = Date.parse(runtime.snapshot().clock!.currentTime)
  await runtime.runMaximumPace(new Date(start + 10_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
  scene = await displaySceneOf(registry, runtime, person)
})
afterAll(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

describe('the operation flow: proposal → review → element default → pop-over → approve → executed', () => {
  test('a person approves an AI agent\'s proposal from its element\'s pop-over, and the Plant does it', async () => {
    // 1. An AI agent proposes to shut the PORV's block valve.
    const proposed = await runtime.invokeCapability(agent, { capabilityId: 'world.process-plant.control.propose', input: {
      plantId, tagId: 'MOV-8000A', value: 0, reason: 'Isolate the relief line', evidence: ['PT-455'],
    } })
    if (proposed.kind !== 'command' || !proposed.result.ok) throw new Error(`the proposal was refused: ${JSON.stringify(proposed)}`)
    const proposalId = proposed.result.commandId

    // 2. Its review subject: the item's own element on the Plant, as the window's chip and the chat card's Review name it.
    const operator = clientFor(person)
    const held = await operator.proposals(sceneId, plantId)
    const pending = held.proposals.find(entry => entry.proposal.id === proposalId)!.proposal
    expect(pending).toMatchObject({ item, status: 'pending' })
    const subject = reviewSubject(plantId, pending)
    expect(subject).toBe(`${plantId}#${item}`)

    // 3. The window composes the subject's World default: it draws the item as an element of the Plant's flow, a node
    //    whose pop-over carries the Plant's actions (the plugin's embed contribution).
    const composed = await composeDefault(scene, subject)
    if (!composed.ok) throw new Error(`the default was refused: ${JSON.stringify(composed.issues)}`)
    const view = await compileVignette(scene, composed.state)
    const flow = view.sections.find(section => section.kind === 'topology')
    if (flow?.kind !== 'topology') throw new Error('the default draws no flow')
    expect([flow.pluginId, flow.objectId]).toEqual(['process-plant', plantId])
    expect(flow.nodes.map(node => node.id)).toContain(item)
    expect(typeof processPlantEmbed.elementActions).toBe('function')

    // 4. The pop-over's actions, read as ElementActions reads them: the pending card with approve, and the item's own
    //    controls for select-check-execute, each write checked by World.
    expect((await operatedItems(operator, sceneId, plantId)).has(item)).toBe(true)
    const shown = await readElementOperation(operator, sceneId, plantId, item)
    expect(shown.proposals.map(proposal => proposal.id)).toEqual([proposalId])
    const now = operationNow(shown.read!.sample, shown.read!.units)
    const card = proposalCard(shownProposal(item, shown.proposals, now)!, shown.reviews.get(proposalId) ?? null, shown.item, now)
    expect(card).toMatchObject({ status: 'pending', approve: { enabled: true } })
    const controls = itemControlView(shown.item, now, shown.resets).controls
    expect(controls.length).toBeGreaterThan(0)
    const write = shown.item.offered[0]!.control
    expect(await operator.validate(sceneId, plantId, { path: write.path, value: 0 })).toEqual({ accepted: true })

    // 5. A person approves in the pop-over; the stored write executes under their command, logged with the proposal.
    expect(await operator.decide(sceneId, plantId, proposalId, 'approve', null)).toMatchObject({ ok: true })
    const start = Date.parse(runtime.snapshot().clock!.currentTime)
    await runtime.runMaximumPace(new Date(start + 13_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
    const after = await readElementOperation(operator, sceneId, plantId, item)
    expect(after.read!.log).toContainEqual(expect.objectContaining({ kind: 'approval', proposalId, origin: 'person', actorId: person.id }))
    expect((await operator.proposals(sceneId, plantId)).proposals.find(entry => entry.proposal.id === proposalId)!.proposal.status).toBe('approved')
    const position = after.read!.sample.values.find(entry => entry.path === 'pressurizer.blockValveEffectivePositionFraction')
    expect(position?.value).toBeLessThanOrEqual(0.05)

    // 6. The window's operations log lists the approval.
    expect((await readOperationsLog(sceneId, plantId, operator)).map(row => [row.who, row.action, row.chain])).toEqual([
      ['Operator', expect.stringMatching(/^SHUT MOV-8000A /), expect.stringMatching(/^approved an AI agent's proposal of /)],
    ])
  }, 120_000)

  test('the operations log and every item\'s pop-over write each value they show in its signal\'s unit', async () => {
    const operator = clientFor(person)
    expect(await readOperationsLog(sceneId, plantId, operator)).toBeArray()
    const { items } = await operator.controls(sceneId, plantId, null)
    const failed: string[] = []
    for (const listed of items) {
      const shown = await readElementOperation(operator, sceneId, plantId, listed.id)
      if (shown.read === null) continue
      try { itemControlView(shown.item, operationNow(shown.read.sample, shown.read.units), shown.resets) } catch (error) { failed.push(`${listed.id}: ${error instanceof Error ? error.message : String(error)}`) }
    }
    expect(failed).toEqual([])
    // Among them valves no offered control moves: where they stand is a signal of its own.
    const moved = new Set(items.flatMap(entry => entry.offered.map(({ control }) => control.state)))
    expect(items.filter(entry => entry.position !== undefined && !moved.has(entry.position.path)).map(entry => entry.id)).toContain('pressurizer.safetyValves')
  }, 120_000)
})
