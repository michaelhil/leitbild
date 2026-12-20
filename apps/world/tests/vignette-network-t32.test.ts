import { newWorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { displaySceneOf } from '../src/core/api/display-capabilities.ts'
import type { ActorId, IsoTimestamp, ObjectId } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { composeVignette } from '../src/features/displays/compose/compose.ts'
import { compileVignette, sampleVignette, type ViewScene } from '../src/features/displays/compose/view.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenes } from '../src/scenes/definitions.ts'
import { VIGNETTE_ROW_PX } from '../src/ui/embed/vignette/grid.ts'
import { networkDrawing } from '../src/ui/embed/vignette/network.ts'
import { measureCpu } from './helpers/network-layout-measure.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// T32 on the real compose path (architecture B2): a network vignette composed as the Assistant composes it, around the
// Halden switchyard at one and two station hops, compiled by World (scope, server sizing, ELK) and drawn by the
// renderer: ≤ 2 crossings, no overlapping boxes, every name whole, warm p95 CPU of the compile ≤ 30 ms, cold reported.

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
const person = { id: 'actor:human:t32' as ActorId, label: 'T32', role: 'operator' as const }
const GRID = 'halden-four-unit' as ObjectId
let registry: SceneRegistry
let dataDir: string
let scene: ViewScene
beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'leitbild-t32-'))
  registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir, workspaceId: newWorkspaceId(), preparedScenes: builtinScenes,
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
    runtimeAdapters: assembly.runtimeAdapters,
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }),
  })
  const runtime = await registry.create({ preparedId: 'halden-normal-operation' })
  await runtime.setClock({ paused: true })
  await runtime.runMaximumPace(new Date(Date.parse(runtime.snapshot().clock!.currentTime) + 10_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
  scene = await displaySceneOf(registry, runtime, person)
})
afterAll(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

describe('T32 on the real compose path', () => {
  for (const hops of [1, 2]) {
    test(`the Halden ${hops}-hop network vignette: ≤ 2 crossings, no overlaps, names whole, warm p95 compile CPU ≤ 30 ms`, async () => {
      const graph = await scene.port.topology(GRID)
      if ('refused' in graph) throw new Error(graph.refused.message)
      const media = graph.media.filter(medium => (medium.level?.value ?? 0) >= 300).map(medium => medium.label)
      const outcome = await composeVignette(scene, {
        title: 'Halden switchyard network', question: 'How is the switchyard connected?', subjects: [GRID],
        views: [{ kind: 'topology', around: [`${GRID}#bus:curated-halden-pwr-switchyard@420`], media, reach: 2 * hops }],
      })
      if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues))
      const report = await measureCpu(() => compileVignette(scene, outcome.state), 20)
      const view = await compileVignette(scene, outcome.state)
      const section = view.sections.find(entry => entry.kind === 'topology')
      if (section?.kind !== 'topology') throw new Error(`no topology drawn: ${view.sections.map(entry => entry.kind).join(', ')}`)
      const { layout } = section
      const sample = await sampleVignette(scene, outcome.state)
      const drawing = networkDrawing(section, sample.observations)
      console.log(`T32 compose path, Halden ${hops}-hop: ${section.nodes.length} nodes, ${layout.width}×${layout.height} grid, ${layout.crossings} crossings; compile cold ${report.coldMs.toFixed(1)} ms CPU, warm p95 ${report.warmP95Ms.toFixed(1)} ms (quiet ms)`)
      expect(layout.crossings).toBeLessThanOrEqual(2)
      const boxes = layout.nodes
      const overlapping = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).map(b => `${a.id} × ${b.id}`))
      expect(overlapping).toEqual([])
      const named = new Map(section.nodes.map(node => [node.id, node.shortLabel ?? node.label]))
      expect(drawing.texts.filter(text => !text.rows.some(row => row.parts.some(part => part.kind === 'name' && part.text === named.get(text.id)))).map(text => text.id)).toEqual([])
      expect(drawing.height).toBe(layout.height * VIGNETTE_ROW_PX)
      expect(report.warmP95Ms).toBeLessThanOrEqual(30)
    })
  }
})
