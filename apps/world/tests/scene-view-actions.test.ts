import { expect, test } from 'bun:test'
import { geoPointFromLonLat, type IsoTimestamp, type SpatialState } from '../src/core/model/index.ts'
import { fitObjectsTarget, sceneViewButtons, type SceneViewButton } from '../src/ui/scene-view-actions.ts'

const positioned = (lon: number, lat: number): { readonly spatial: SpatialState } => ({ spatial: { frame: { kind: 'wgs84' }, position: { point: geoPointFromLonLat(lon, lat), observedAt: '2026-01-01T00:00:00Z' as IsoTimestamp } } })

test('camera fitting uses only supplied positions; absent geography is unavailable', () => {
  expect(fitObjectsTarget([])).toBeNull()
  const absent = { spatial: { frame: { kind: 'wgs84' as const } } }
  expect(fitObjectsTarget([absent])).toBeNull()
  expect(fitObjectsTarget([absent, positioned(11.4, 59.1)])).toEqual({ kind: 'point', center: [11.4, 59.1] })
  expect(fitObjectsTarget([positioned(12, 60), positioned(11, 59), positioned(10, 61)])).toEqual({ kind: 'bounds', bounds: [[10, 59], [12, 61]] })
})

test('the map always offers the switch between light and dark mode, and Fit selection only while an object with a map position is selected', () => {
  const toLight: SceneViewButton = { id: 'theme', label: 'Switch to light mode', icon: 'sun', disabledReason: null }
  const toDark: SceneViewButton = { id: 'theme', label: 'Switch to dark mode', icon: 'moon', disabledReason: null }
  const selection: SceneViewButton = { id: 'fit-selected', label: 'Fit the selected object', icon: 'focus', disabledReason: null }
  // The switch names and pictures the mode a press changes to.
  expect(sceneViewButtons({ theme: 'dark', selectionOnMap: false })).toEqual([toLight])
  expect(sceneViewButtons({ theme: 'light', selectionOnMap: false })).toEqual([toDark])
  expect(sceneViewButtons({ theme: 'light', selectionOnMap: true })).toEqual([toDark, selection])
  // Each button names its own target: no two share a label.
  const labels = sceneViewButtons({ theme: 'dark', selectionOnMap: true }).map(button => button.label)
  expect(new Set(labels).size).toBe(labels.length)
})
