// Planning's frame address and the Host addresses it builds: `session` without `demo` is the session Planning is
// shown beside, `scene` the scene page it is on, and every address built beside it is a scene page address that
// keeps both (lanes.md, Plans in the scene).
import { describe, expect, test } from 'bun:test'
import type { WorkspaceOpenMessage } from '@leitbild/contracts'
import { createGo, createHostAddresses, readPlanningQuery } from './address.ts'

const workspace = '0b4b9a52-2f7e-4c1a-9d3e-00000000000a'

describe('the router', () => {
  test('`session` without `demo` is the session Planning is shown beside; `scene` is the scene page', () => {
    expect(readPlanningQuery('?scene=supply-run&session=scene-1')).toEqual({
      plan: null, demo: null, scene: 'supply-run', demoScene: null, besideScene: 'scene-1', unreadableScene: false, agents: null, option: null,
    })
    expect(readPlanningQuery('?session=scene-1&plan=plan-7&agents=room-2')).toMatchObject({ plan: 'plan-7', besideScene: 'scene-1', demoScene: null, agents: 'room-2', scene: null })
  })

  test('`session` with `demo` stays the guided demo\'s session, never a session to be beside', () => {
    expect(readPlanningQuery('?demo=nuclear-maintenance-planning&session=scene-1&option=opt-1')).toMatchObject({
      demo: 'nuclear-maintenance-planning', demoScene: 'scene-1', besideScene: null, unreadableScene: false, option: 'opt-1',
    })
  })

  test('without `session` Planning is beside no session', () => {
    expect(readPlanningQuery('')).toMatchObject({ besideScene: null, demoScene: null, unreadableScene: false, scene: null })
    expect(readPlanningQuery('?plan=plan-7')).toMatchObject({ plan: 'plan-7', besideScene: null, unreadableScene: false })
  })

  test('a `session` that names no session is said, never read as "beside no session"', () => {
    expect(readPlanningQuery('?session=%20bad%2Fid')).toMatchObject({ besideScene: null, unreadableScene: true })
    expect(readPlanningQuery('?demo=supply-run&session=%20bad')).toMatchObject({ demoScene: null, besideScene: null, unreadableScene: false })
  })
})

describe('Host addresses', () => {
  test('beside a session every address is the scene page with the scene and the session', () => {
    const beside = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1', scene: 'supply-run' })
    expect(beside.workspace('library')).toBe('/?scene=supply-run&session=scene-1&planning=library')
    expect(beside.workspace('plan-7')).toBe('/?scene=supply-run&session=scene-1&planning=plan-7')
    expect(beside.workspace()).toBe('/?scene=supply-run&session=scene-1')
  })

  test('the open Assistant conversation is kept', () => {
    const beside = createHostAddresses(workspace, { agents: 'room-2', besideScene: 'scene-1', scene: 'supply-run' })
    expect(beside.workspace('plan-7')).toBe('/?scene=supply-run&session=scene-1&agents=room-2&planning=plan-7')
    // The guided demo pages' map links.
    expect(beside.world('scene-1', 'delivery-truck')).toBe('/?scene=supply-run&session=scene-1&agents=room-2&focus=delivery-truck')
    expect(beside.world('scene-1', 'maintenance', 'serviceWaterPumpA', 'opt-1'))
      .toBe('/?scene=supply-run&session=scene-1&agents=room-2&focus=maintenance&element=serviceWaterPumpA&option=opt-1')
  })

  test('a plan linked to another session opens beside that session', () => {
    const beside = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1', scene: 'supply-run' })
    expect(beside.planBeside('plan-7', 'scene-9')).toBe('/?scene=supply-run&session=scene-9&planning=plan-7')
  })

  test('shown alone, outside a scene page, Planning links to its own page and World\'s', () => {
    const alone = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1', scene: null })
    expect(alone.workspace('library')).toBe(`/workspaces/${workspace}/planning`)
    expect(alone.workspace('plan-7')).toBe(`/workspaces/${workspace}/planning?plan=plan-7`)
    expect(alone.world('scene-1', 'delivery-truck')).toBe(`/workspaces/${workspace}/world/scenes/scene-1?focus=delivery-truck`)
  })

  test('beside a session in the Host\'s frame Planning asks the Host to show the address in place, never loads it', () => {
    const posted: WorkspaceOpenMessage[] = [], assigned: string[] = []
    const ports = { post: (message: WorkspaceOpenMessage) => { posted.push(message) }, assign: (address: string) => { assigned.push(address) } }
    const address = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1', scene: 'supply-run' }).workspace('plan-7')
    createGo('scene-1', { ...ports, framed: true })(address)
    expect(posted).toEqual([{ type: 'leitbild:workspace-open', address: '/?scene=supply-run&session=scene-1&planning=plan-7' }])
    expect(assigned).toEqual([])
    // Only a scene page address is asked for.
    expect(() => createGo('scene-1', { ...ports, framed: true })('https://example.org/elsewhere')).toThrow()
    expect(posted).toHaveLength(1)
  })

  test('beside no session, or outside a Host frame, the address is loaded', () => {
    const posted: WorkspaceOpenMessage[] = [], assigned: string[] = []
    const ports = { post: (message: WorkspaceOpenMessage) => { posted.push(message) }, assign: (address: string) => { assigned.push(address) } }
    createGo(null, { ...ports, framed: true })('/?scene=supply-run&planning=library')
    createGo('scene-1', { ...ports, framed: false })('/?scene=supply-run&session=scene-1&planning=library')
    expect(posted).toEqual([])
    expect(assigned).toEqual(['/?scene=supply-run&planning=library', '/?scene=supply-run&session=scene-1&planning=library'])
  })
})
