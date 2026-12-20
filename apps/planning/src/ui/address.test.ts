// Planning's frame address and the Host addresses it builds: `scene` without `demo` is the scene Planning is
// shown beside, and every address built beside it keeps it as `world` (lanes.md, Plans in the scene).
import { describe, expect, test } from 'bun:test'
import type { WorkspaceOpenMessage } from '@leitbild/contracts'
import { createGo, createHostAddresses, readPlanningQuery } from './address.ts'

const workspace = '0b4b9a52-2f7e-4c1a-9d3e-00000000000a'

describe('the router', () => {
  test('`scene` without `demo` is the scene Planning is shown beside', () => {
    expect(readPlanningQuery('?scene=scene-1')).toEqual({ plan: null, demo: null, demoScene: null, besideScene: 'scene-1', unreadableScene: false, agents: null, option: null })
    expect(readPlanningQuery('?scene=scene-1&plan=plan-7&agents=room-2')).toMatchObject({ plan: 'plan-7', besideScene: 'scene-1', demoScene: null, agents: 'room-2' })
  })

  test('`scene` with `demo` stays the guided demo\'s scene, never a scene to be beside', () => {
    expect(readPlanningQuery('?demo=nuclear-maintenance-planning&scene=scene-1&option=opt-1')).toEqual({
      plan: null, demo: 'nuclear-maintenance-planning', demoScene: 'scene-1', besideScene: null, unreadableScene: false, agents: null, option: 'opt-1',
    })
  })

  test('without `scene` Planning is beside no scene, as before', () => {
    expect(readPlanningQuery('')).toMatchObject({ besideScene: null, demoScene: null, unreadableScene: false })
    expect(readPlanningQuery('?plan=plan-7')).toMatchObject({ plan: 'plan-7', besideScene: null, unreadableScene: false })
  })

  test('a `scene` that names no scene is said, never read as "beside no scene"', () => {
    expect(readPlanningQuery('?scene=%20bad%2Fid')).toMatchObject({ besideScene: null, unreadableScene: true })
    // With `demo` the guided page says it, as before.
    expect(readPlanningQuery('?demo=supply-run&scene=%20bad')).toMatchObject({ demoScene: null, besideScene: null, unreadableScene: false })
  })
})

describe('Host addresses', () => {
  test('beside a scene every address names it as `world`', () => {
    const beside = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1' })
    expect(beside.workspace('library')).toBe(`/workspaces/${workspace}?world=scene-1&planning=library`)
    expect(beside.workspace('plan-7')).toBe(`/workspaces/${workspace}?world=scene-1&planning=plan-7`)
    expect(beside.workspace()).toBe(`/workspaces/${workspace}?world=scene-1`)
  })

  test('the open Assistant conversation is kept beside a scene', () => {
    const beside = createHostAddresses(workspace, { agents: 'room-2', besideScene: 'scene-1' })
    expect(beside.workspace('plan-7')).toBe(`/workspaces/${workspace}?agents=room-2&world=scene-1&planning=plan-7`)
  })

  test('a plan linked to another scene opens beside that scene', () => {
    const beside = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1' })
    expect(beside.planBeside('plan-7', 'scene-9')).toBe(`/workspaces/${workspace}?world=scene-9&planning=plan-7`)
  })

  test('beside a scene in the Host\'s frame Planning asks the Host to show the address in place, never loads it', () => {
    const posted: WorkspaceOpenMessage[] = [], assigned: string[] = []
    const ports = { post: (message: WorkspaceOpenMessage) => { posted.push(message) }, assign: (address: string) => { assigned.push(address) } }
    const address = createHostAddresses(workspace, { agents: null, besideScene: 'scene-1' }).workspace('plan-7')
    createGo('scene-1', { ...ports, framed: true })(address)
    expect(posted).toEqual([{ type: 'leitbild:workspace-open', address: `/workspaces/${workspace}?world=scene-1&planning=plan-7` }])
    expect(assigned).toEqual([])
    // Only a Workspace address is asked for.
    expect(() => createGo('scene-1', { ...ports, framed: true })('https://example.org/elsewhere')).toThrow()
    expect(posted).toHaveLength(1)
  })

  test('beside no scene, or outside a Host frame, the address is loaded as before', () => {
    const posted: WorkspaceOpenMessage[] = [], assigned: string[] = []
    const ports = { post: (message: WorkspaceOpenMessage) => { posted.push(message) }, assign: (address: string) => { assigned.push(address) } }
    createGo(null, { ...ports, framed: true })(`/workspaces/${workspace}?planning=library`)
    createGo('scene-1', { ...ports, framed: false })(`/workspaces/${workspace}?world=scene-1&planning=library`)
    expect(posted).toEqual([])
    expect(assigned).toEqual([`/workspaces/${workspace}?planning=library`, `/workspaces/${workspace}?world=scene-1&planning=library`])
  })

  test('beside no scene the addresses are as before', () => {
    const alone = createHostAddresses(workspace, { agents: null, besideScene: null })
    expect(alone.workspace('library')).toBe(`/workspaces/${workspace}?planning=library`)
    expect(alone.workspace()).toBe(`/workspaces/${workspace}`)
    const withRoom = createHostAddresses(workspace, { agents: 'room-2', besideScene: null })
    expect(withRoom.workspace('plan-7')).toBe(`/workspaces/${workspace}?agents=room-2&planning=plan-7`)
    // The guided demo pages' map links.
    expect(withRoom.world('scene-1', 'unit:delivery-truck')).toBe(`/workspaces/${workspace}?agents=room-2&world=scene-1&focus=unit%3Adelivery-truck`)
    expect(alone.world('scene-1', 'plant:maintenance', 'serviceWaterPumpA', 'opt-1')).toBe(`/workspaces/${workspace}?world=scene-1&focus=plant%3Amaintenance&element=serviceWaterPumpA&option=opt-1`)
  })
})
