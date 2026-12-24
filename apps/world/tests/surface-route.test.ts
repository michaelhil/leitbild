import { describe, expect, test } from 'bun:test'
import { embeddedViewListingSchema, workspaceSurfacePlaceMessageSchema } from '@leitbild/contracts'
import type { ObjectId } from '../src/core/model/index.ts'
import { dashboardDeckEntry, type AnswerDeckEntry, type AssetDeckEntry } from '../src/ui/process-display/display-deck.ts'
import {
  deckEntrySurface,
  formatWorldSurface,
  parseWorldSurface,
  presentSurface,
  procedureWindowSurface,
  readSurfaceRoute,
  requestSurfacePlace,
  surfacePlaceMessage,
  surfaceRouteQuery,
  type SurfaceSubject,
  type WorldSurface,
} from '../src/ui/surface-route.ts'

const workspaceId = '1e828b43-37fc-4437-aa70-302d7f442ceb'
const scene = { workspaceId, sceneId: 'scene-1' }
const unit1 = 'plant-u1' as ObjectId
const unit2 = 'plant-u2' as ObjectId

const surfaces: ReadonlyArray<readonly [string, WorldSurface]> = [
  ['map:scene', { kind: 'map' }],
  ['display:plant-u1', { kind: 'display', objectId: unit1 }],
  ['display:dashboard', { kind: 'dashboard' }],
  ['procedures:plant-u1', { kind: 'procedures', objectId: unit1 }],
  ['ride:train-1', { kind: 'ride', objectId: 'train-1' as ObjectId }],
  ['drive:train-1', { kind: 'drive', objectId: 'train-1' as ObjectId }],
]

describe('World\'s surface strings', () => {
  test.each(surfaces)('%s parses and formats back to itself', (text, surface) => {
    expect(parseWorldSurface(text)).toEqual(surface)
    expect(formatWorldSurface(surface)).toBe(text)
  })

  test('an object id keeps its own colons, dots and dashes', () => {
    const objectId = 'substation.NO-1:bay_2' as ObjectId
    expect(parseWorldSurface(`procedures:${objectId}`)).toEqual({ kind: 'procedures', objectId })
    expect(parseWorldSurface(formatWorldSurface({ kind: 'display', objectId }))).toEqual({ kind: 'display', objectId })
  })

  test.each([
    'map', 'map:', 'map:x', 'map:scene-1', 'map:plant-u1', 'map:run', 'maps:scene', 'display', 'display:', 'procedures:', 'dashboard', 'Display:plant-u1', 'displays:plant-u1', 'procedure:plant-u1',
    'chat:room-1', 'procedures:dashboard page', 'display:plant u1', 'display::u1', 'display:-u1', ' display:plant-u1',
    `display:${'a'.repeat(129)}`, `display:${'a'.repeat(300)}`,
  ])('%p is no surface', text => {
    expect(parseWorldSurface(text)).toBeNull()
  })

  test('the dashboard\'s word is not an object\'s display, and formats to nothing else', () => {
    expect(parseWorldSurface('display:dashboard')).toEqual({ kind: 'dashboard' })
    expect(() => formatWorldSurface({ kind: 'display', objectId: 'dashboard' as ObjectId })).toThrow('has no display surface')
    // Procedures have no such word: a unit of that id is a unit.
    expect(parseWorldSurface('procedures:dashboard')).toEqual({ kind: 'procedures', objectId: 'dashboard' as ObjectId })
  })

  test('the page\'s query names a surface beside the scene\'s own selection', () => {
    expect(readSurfaceRoute('')).toEqual({ kind: 'scene' })
    expect(readSurfaceRoute('?focus=plant-u1&element=sgA')).toEqual({ kind: 'scene' })
    expect(readSurfaceRoute('?surface=display%3Aplant-u1')).toEqual({ kind: 'surface', surface: { kind: 'display', objectId: unit1 } })
    expect(readSurfaceRoute('?focus=plant-u2&surface=procedures:plant-u1&roles=a')).toEqual({ kind: 'surface', surface: { kind: 'procedures', objectId: unit1 } })
    expect(readSurfaceRoute('?surface=display:dashboard')).toEqual({ kind: 'surface', surface: { kind: 'dashboard' } })
    expect(readSurfaceRoute('?surface=map%3Ascene&roles=a')).toEqual({ kind: 'surface', surface: { kind: 'map' } })
    // Text that is no surface is kept to be refused in place; it never reads as "no surface".
    expect(readSurfaceRoute('?surface=')).toEqual({ kind: 'unknown', text: '' })
    expect(readSurfaceRoute('?surface=map')).toEqual({ kind: 'unknown', text: 'map' })
    expect(readSurfaceRoute('?surface=map:x')).toEqual({ kind: 'unknown', text: 'map:x' })
    expect(readSurfaceRoute('?surface=chat:room-1')).toEqual({ kind: 'unknown', text: 'chat:room-1' })
  })

  test('the page names the same surface again when it rewrites its address, and keeps text it will refuse', () => {
    for (const search of ['?surface=map:scene', '?surface=display:plant-u1', '?surface=display:dashboard', '?surface=procedures:plant-u1', '?surface=map', '?surface=map:x', '?surface=']) {
      const route = readSurfaceRoute(search)
      expect(readSurfaceRoute(`?${new URLSearchParams(surfaceRouteQuery(route))}`)).toEqual(route)
    }
    expect(surfaceRouteQuery(readSurfaceRoute('?focus=plant-u1'))).toEqual({})
    expect(surfaceRouteQuery(readSurfaceRoute('?surface=procedures:plant-u1'))).toEqual({ surface: 'procedures:plant-u1' })
    expect(surfaceRouteQuery(readSurfaceRoute('?surface=map:scene'))).toEqual({ surface: 'map:scene' })
  })
})

describe('what a surface opens in the joined scene', () => {
  const subjects: Readonly<Record<string, SurfaceSubject>> = {
    [unit1]: { label: 'Unit 1', hasOverview: true, runsProcedures: true, hasInside: false },
    'front': { label: 'Cold front', hasOverview: false, runsProcedures: false, hasInside: false },
    'train-1': { label: '8101', hasOverview: false, runsProcedures: false, hasInside: true },
  }
  const asked: string[] = []
  const subjectOf = (objectId: ObjectId): SurfaceSubject | null => { asked.push(objectId); return subjects[objectId] ?? null }
  const present = (text: string, sceneHasMap = true) => {
    const route = readSurfaceRoute(`?${new URLSearchParams({ surface: text })}`)
    if (route.kind === 'scene') throw new Error('a surface was expected')
    return presentSurface(route, subjectOf, sceneHasMap)
  }

  test('the map shows the scene\'s map alone, and asks about no object', () => {
    asked.length = 0
    expect(present('map:scene')).toEqual({ kind: 'map' })
    expect(asked).toEqual([])
  })

  test('a scene without a map refuses the map in place, and shows every other surface as it does with one', () => {
    expect(present('map:scene', false)).toEqual({ kind: 'refused', reason: 'This scene has no map.' })
    for (const text of ['display:plant-u1', 'display:dashboard', 'procedures:plant-u1', 'display:plant-u2', 'display:front', 'chat:room-1']) {
      expect(present(text, false)).toEqual(present(text, true))
    }
  })

  test('an observed asset\'s overview opens the display window on that asset', () => {
    expect(present('display:plant-u1')).toEqual({ kind: 'display', target: { kind: 'asset', objectId: unit1 } })
  })

  test('the dashboard opens whatever the scene holds, and asks about no object', () => {
    asked.length = 0
    expect(present('display:dashboard')).toEqual({ kind: 'display', target: { kind: 'dashboard' } })
    expect(asked).toEqual([])
  })

  test('a unit that runs procedures opens its procedure window', () => {
    expect(present('procedures:plant-u1')).toEqual({ kind: 'procedures', objectId: unit1 })
  })

  test('text that is no surface is refused with what a screen can show', () => {
    const canShow = 'A screen shows the scene\'s map, an asset\'s overview display, the scene\'s dashboard, a unit\'s procedures or the view from inside a vehicle.'
    expect(present('map')).toEqual({ kind: 'refused', reason: `World has nothing to show for “map”. ${canShow}` })
    // Only `map:scene` is the map: no other subject names it, and none is quietly read as it.
    expect(present('map:x')).toEqual({ kind: 'refused', reason: `World has nothing to show for “map:x”. ${canShow}` })
    expect(present('')).toMatchObject({ kind: 'refused', reason: expect.stringContaining('World has nothing to show for “”.') })
    const long = present(`display:${'x'.repeat(400)}`)
    expect(long).toMatchObject({ kind: 'refused', reason: expect.stringContaining(`“display:${'x'.repeat(72)}…”`) })
  })

  test('an object this screen does not see is refused by name, for a display and for procedures', () => {
    expect(present('display:plant-u2')).toEqual({ kind: 'refused', reason: 'This scene has no object “plant-u2” that this screen can see, so its overview display cannot be shown.' })
    expect(present('procedures:plant-u2')).toEqual({ kind: 'refused', reason: 'This scene has no object “plant-u2” that this screen can see, so its procedures cannot be shown.' })
  })

  test('an object without an overview display is refused by its label', () => {
    expect(present('display:front')).toEqual({ kind: 'refused', reason: 'Cold front has no overview display in this scene.' })
  })

  test('a vehicle is shown from inside, for whoever rides along and for whoever drives; what has no inside is refused by its label', () => {
    expect(present('ride:train-1')).toEqual({ kind: 'inside', objectId: 'train-1' as ObjectId, as: 'ride' })
    expect(present('drive:train-1', false)).toEqual({ kind: 'inside', objectId: 'train-1' as ObjectId, as: 'drive' })
    expect(present('ride:front')).toEqual({ kind: 'refused', reason: 'Cold front has no view from inside in this scene.' })
    expect(present('drive:train-9')).toEqual({ kind: 'refused', reason: 'This scene has no object “train-9” that this screen can see, so its view from inside cannot be shown.' })
  })

  test('an object no plugin runs procedures for is refused by its label', () => {
    expect(present('procedures:front')).toEqual({ kind: 'refused', reason: 'Cold front has no procedures in this scene.' })
  })

  test('an overview does not stand in for procedures, nor procedures for an overview', () => {
    const only = (subject: SurfaceSubject) => (text: string) => {
      const route = readSurfaceRoute(`?surface=${text}`)
      if (route.kind === 'scene') throw new Error('a surface was expected')
      return presentSurface(route, () => subject, true).kind
    }
    expect(only({ label: 'Unit 2', hasOverview: true, runsProcedures: false, hasInside: false })('procedures:plant-u2')).toBe('refused')
    expect(only({ label: 'Unit 2', hasOverview: false, runsProcedures: true, hasInside: false })('display:plant-u2')).toBe('refused')
  })
})

describe('"Open on another screen…"', () => {
  const asset: AssetDeckEntry = { source: 'asset', key: 'asset:scene-1:plant-u1', title: 'Unit 1', caption: 'Overview', kind: 'generated', asset: { objectId: unit1, pluginId: 'process-plant', label: 'Unit 1' }, inScene: true }
  const listing = (viewType: string) => embeddedViewListingSchema.parse({
    key: 'a1',
    caption: 'Answer',
    envelope: { moduleId: 'world', viewType, subject: { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-1' }, title: 'Dashboard', height: 600, state: '{"scope":"scene"}' },
  })

  test('an asset\'s overview and the dashboard have an address; no other display of the window has', () => {
    expect(deckEntrySurface(asset)).toEqual({ surface: { kind: 'display', objectId: unit1 }, title: 'Unit 1 · Overview' })
    expect(deckEntrySurface(dashboardDeckEntry('scene-1', listing('display.dashboard').envelope))).toEqual({ surface: { kind: 'dashboard' }, title: 'Dashboard · Whole scene' })
    expect(deckEntrySurface({ ...asset, inScene: false, caption: 'No longer in this scene' })).toBeNull()
    expect(deckEntrySurface({ ...asset, asset: { ...asset.asset, objectId: 'dashboard' as ObjectId } })).toBeNull()
    const answer: AnswerDeckEntry = { source: 'answer', key: 'answer:a1', title: 'SG A level', caption: 'Answer', kind: 'advice', listing: listing('display.vignette'), otherScene: false, listed: true, refusal: null }
    expect(deckEntrySurface(answer)).toBeNull()
  })

  test('a unit\'s procedure window is its procedures surface', () => {
    expect(procedureWindowSurface({ objectId: unit2, label: 'Unit 2' })).toEqual({ surface: { kind: 'procedures', objectId: unit2 }, title: 'Procedures · Unit 2' })
  })

  test('a title longer than the contract allows is cut, never refused', () => {
    const placed = procedureWindowSurface({ objectId: unit1, label: 'U'.repeat(200) })
    expect(placed.title).toHaveLength(120)
    expect(placed.title.endsWith('…')).toBe(true)
    expect(() => surfacePlaceMessage(scene, placed)).not.toThrow()
  })

  test('asks the Host, at its origin, with the contract\'s message about this page\'s scene', () => {
    const posted: Array<{ readonly message: unknown; readonly origin: string }> = []
    const host = { parent: { postMessage: (message: unknown, origin: string) => { posted.push({ message, origin }) } }, origin: 'https://leitbild.test' }
    requestSurfacePlace(scene, deckEntrySurface(asset)!, host)
    requestSurfacePlace(scene, procedureWindowSurface({ objectId: unit2, label: 'Unit 2' }), host)
    const subject = { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-1' }
    expect(posted).toEqual([
      { message: { type: 'leitbild:surface-place', surface: { moduleId: 'world', subject, surface: 'display:plant-u1', title: 'Unit 1 · Overview' } }, origin: 'https://leitbild.test' },
      { message: { type: 'leitbild:surface-place', surface: { moduleId: 'world', subject, surface: 'procedures:plant-u2', title: 'Procedures · Unit 2' } }, origin: 'https://leitbild.test' },
    ])
    // What the Host parses is what was sent, and a frame can be sent it: a plain object, no proxy.
    for (const { message } of posted) {
      expect(workspaceSurfacePlaceMessageSchema.parse(message)).toEqual(message as never)
      expect(structuredClone(message)).toEqual(message)
    }
  })

  test('never asks for a scene it cannot name', () => {
    const placed = procedureWindowSurface({ objectId: unit1, label: 'Unit 1' })
    expect(() => surfacePlaceMessage({ workspaceId: 'not-a-workspace', sceneId: 'scene-1' }, placed)).toThrow()
    expect(() => surfacePlaceMessage({ workspaceId, sceneId: '' }, placed)).toThrow()
    expect(() => surfacePlaceMessage(scene, { surface: placed.surface, title: '' })).toThrow()
  })
})
