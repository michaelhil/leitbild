import { describe, expect, test } from 'bun:test'
import { sceneViewAddress, sceneViewMenuLabel, sceneViewOf } from './scene-view.ts'

const WORKSPACE = 'https://leitbild.app/workspaces/ws'

describe('a scene\'s simulation or its plans', () => {
  test('the plans show while Planning is open beside the scene', () => {
    expect(sceneViewOf(null)).toBe('simulation')
    expect(sceneViewOf('library')).toBe('plans')
    expect(sceneViewOf('plan-1')).toBe('plans')
  })

  test('Plans opens the Library for this scene and keeps the rest of the address, so the World frame keeps its document', () => {
    const plans = sceneViewAddress(`${WORKSPACE}?world=scene-1&focus=unit%3Atruck&surface=display%3Aunit-1&agents=room-1`, 'plans')
    expect(plans.searchParams.get('planning')).toBe('library')
    expect([...plans.searchParams.keys()]).toEqual(['world', 'focus', 'surface', 'agents', 'planning'])
    expect(plans.searchParams.get('focus')).toBe('unit:truck')
    expect(plans.pathname).toBe('/workspaces/ws')
    // An open plan gives way to the Library.
    expect(sceneViewAddress(`${WORKSPACE}?world=scene-1&planning=plan-1`, 'plans').search).toBe('?world=scene-1&planning=library')
  })

  test('Simulation leaves Planning and only Planning', () => {
    expect(sceneViewAddress(`${WORKSPACE}?world=scene-1&planning=plan-1&agents=room-1`, 'simulation').search).toBe('?world=scene-1&agents=room-1')
    expect(sceneViewAddress(`${WORKSPACE}?world=scene-1&focus=unit%3Atruck&planning=library`, 'simulation').search).toBe('?world=scene-1&focus=unit%3Atruck')
  })

  test('at phone width the More menu offers the other view', () => {
    expect(sceneViewMenuLabel('simulation')).toBe('Show plans')
    expect(sceneViewMenuLabel('plans')).toBe('Show the simulation')
  })
})
