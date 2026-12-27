// The case Definitions are lane A's fixtures, unchanged: a change to a case goes through the fixture (and
// maint's freeze), never through the Definition. Run the scratch generator again if a fixture changes.
import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { workspaceIdSchema } from '@leitbild/contracts'
import { stableJson } from '@leitbild/module-runtime'
import { bundledPlanDefinitions, definitionRevisionId } from './index.ts'
import { startPlan } from './start.ts'

const read = (path: string) => Bun.file(new URL(path, import.meta.url)).json()
const fixture = async (name: string) => read(`../../../../packages/schedule/src/plan/fixtures/${name}`)

describe('Definition fidelity', () => {
  test('Supply run is the converted case2 fixture, unchanged, from the frozen case2 v1.1', async () => {
    expect((await read('./supply-run.plan-definition.json')).inputs).toEqual(await fixture('supply-run.case2.json'))
    const recorded = (await Bun.file(new URL('../../../../packages/schedule/src/plan/fixtures/supply-run.case2.sha256', import.meta.url)).text()).trim().split(/\s+/)
    expect(recorded).toEqual(['b1f7ee7d112ebfb55fbb3a683f958c96019a785f7d8f272642e6e6ed6637e542', 'case2-v1.1.json'])
  })

  test('each Definition starts unlinked; the cases name their World scene; the revision is 16 hex of its document', async () => {
    for (const [file, scene] of [['blank', undefined], ['nuclear-maintenance-planning', 'nuclear-maintenance-planning'], ['supply-run', 'supply-run']] as const) {
      const document = await read(`./${file}.plan-definition.json`)
      const definition = bundledPlanDefinitions.find(entry => entry.id === document.id)!
      expect(definition.inputs.settings.scene).toBeNull()
      expect(definition.inputs.settings.prepared?.id).toBe(scene)
      expect(definition.revisionId).toBe(definitionRevisionId(document))
      expect(definition.revisionId).toBe(createHash('sha256').update(stableJson(document)).digest('hex').slice(0, 16))
    }
  })

  test('a plan Definition reads differently from the World scene it starts from (walk fix 12)', () => {
    for (const definition of bundledPlanDefinitions.filter(entry => entry.inputs.settings.prepared !== undefined)) {
      expect(definition.title.startsWith('Plan: ')).toBe(true)
      expect(definition.title).not.toBe(definition.inputs.settings.prepared!.title)
      expect(definition.title).not.toBe(definition.inputs.settings.title)
    }
  })

  test('a plan made from a case Definition is titled apart from its scene; a title the caller gives wins (walk 2, R2-9)', () => {
    const start = (id: string, edits: Parameters<typeof startPlan>[0]['edits'] = []) => startPlan({
      definition: bundledPlanDefinitions.find(entry => entry.id === id)!, workspaceId: workspaceIdSchema.parse('00000000-0000-4000-8000-0000000000aa'), id: '00000000-0000-4000-8000-000000000009',
      at: '2026-11-11T08:00:00Z', by: { kind: 'human' }, edits,
    }).plan.inputs.settings.title
    for (const definition of bundledPlanDefinitions.filter(entry => entry.inputs.settings.prepared !== undefined)) {
      const title = start(definition.id)
      expect(title).toBe(`${definition.inputs.settings.title}: plan`)
      expect(title).not.toBe(definition.inputs.settings.prepared!.title)
    }
    expect(start('nuclear-maintenance-planning', [{ edit: 'plan', title: 'Week 47' }])).toBe('Week 47')
    expect(start('blank')).toBe('New plan')
  })

  test('New plan has no zone, window, scene or prepared scene', () => {
    const blank = bundledPlanDefinitions.find(entry => entry.id === 'blank')!
    expect(blank.inputs.settings).toMatchObject({ title: 'New plan', timeZone: null, window: null, scene: null, grid: '30min' })
    expect(blank.inputs.settings.prepared).toBeUndefined()
    expect([blank.inputs.jobs, blank.inputs.equipment, blank.inputs.resources, blank.inputs.rules]).toEqual([[], [], [], []])
  })
})
