import { describe, expect, test } from 'bun:test'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { builtinScenes, shippedScenes, worldForm } from '../src/scenes/definitions.ts'
import { liveSurfaceItem, liveSurfaceItems, liveSurfaceListSchema, lookUpLiveSurface } from '../src/scenes/live-surfaces.ts'
import { assertLiveSurfacesBundled, catalogueLiveSurfaceItems, liveSurfaceItemsFor } from '../src/scenes/live-surfaces-catalogue.ts'

describe('the views a screen may show of each shipped scene', () => {
  test('every entry names a bundled scene, and every view a surface it has', () => {
    expect(() => assertLiveSurfacesBundled(liveSurfaceItems, shippedScenes, worldForm)).not.toThrow()
    // That scenes start from the revision every Workspace stores is checked with the installed plugins in featured.test.ts.
    expect(() => assertLiveSurfacesBundled([{ ...liveSurfaceItems[0]!, views: [{ id: 'x', label: 'X', surface: 'display:plant-nowhere' }] }], builtinScenes, worldForm)).toThrow('has no item plant-nowhere')
    expect(() => assertLiveSurfacesBundled([{ ...liveSurfaceItems[0]!, scene: 'not-bundled' }], builtinScenes, worldForm)).toThrow('not bundled')
  })

  test('the committed list is the one the catalogue makes now', () => {
    // A catalogue or scene change needs the list written again; the screen's page reads only the written list.
    if (!Bun.deepEquals(catalogueLiveSurfaceItems(), liveSurfaceItems)) {
      throw new Error('live-surfaces.generated.json is not the list the catalogue makes: run `bun run scripts/live-surfaces.ts` in apps/world')
    }
  })

  test('every startable scene of the demo catalogue is one entry, by its scene id, in catalogue order', () => {
    expect(liveSurfaceItems.map(item => [item.scene, item.label])).toEqual([
      ['halden-offsite-power-restoration', 'Halden: loss of offsite power'],
      ['nordland-corridor-security', 'Northern grid: one line trip, two futures'],
      ['halden-emergency', 'Halden dispatch: medical, police, fire'],
      ['halden-normal-operation', 'Halden: normal operation'],
      ['nordic-frequency-event', 'Nordic frequency event · Kvilldal trip'],
      ['supply-run', 'Supply run'],
      ['two-trains-one-track', 'Two trains, one track · Sarpsborg to Halden'],
      ['halden-quarry', 'Halden quarry'],
      ['horten-moss-ferry', 'Horten to Moss · A ferry that sails itself'],
      ['ports-emergency', 'Emergency at the ports'],
      ['halden-cold-leg-recirculation', 'Halden: cold-leg recirculation'],
      ['lfr-01', 'LFR-01'],
    ])
    // The views other sites' scenes already store keep their ids and surfaces.
    const offsite = liveSurfaceItems[0]!
    expect(offsite.views.map(view => view.id)).toEqual(['dashboard', 'unit-1', 'unit-2', 'unit-3', 'unit-4', 'procedures-1', 'procedures-2', 'procedures-3', 'procedures-4', 'grid', 'map'])
    expect(offsite.views.filter(view => ['dashboard', 'unit-1', 'unit-2', 'procedures-1', 'grid', 'map'].includes(view.id))).toEqual([
      { id: 'dashboard', label: 'Dashboard', surface: 'display:dashboard' },
      { id: 'unit-1', label: 'Unit 1 overview', surface: 'display:halden-1' },
      { id: 'unit-2', label: 'Unit 2 overview', surface: 'display:halden-2' },
      { id: 'procedures-1', label: 'Unit 1 procedures', surface: 'procedures:halden-1' },
      { id: 'grid', label: 'Grid overview', surface: 'display:halden-four-unit' },
      { id: 'map', label: 'Map', surface: 'map:scene' },
    ])
    // A single-unit scene has that unit's views; a dispatch scene its dashboard and map; weather has none.
    expect(liveSurfaceItem(liveSurfaceItems, 'halden-cold-leg-recirculation').views.map(view => view.id)).toEqual(['dashboard', 'unit-2', 'procedures-2', 'map'])
    expect(liveSurfaceItem(liveSurfaceItems, 'halden-emergency').views.map(view => view.id)).toEqual(['dashboard', 'map'])
    expect(liveSurfaceItem(liveSurfaceItems, 'halden-normal-operation').views.some(view => view.surface.includes('weather'))).toBe(false)
    const first = liveSurfaceItems[0]!
    expect(() => liveSurfaceListSchema.parse([first, first])).toThrow('Duplicate scene')
    expect(() => liveSurfaceListSchema.parse([{ ...first, views: [first.views[0], first.views[0]] }])).toThrow('Duplicate view')
    expect(() => liveSurfaceListSchema.parse([{ ...first, scene: '' }])).toThrow()
    expect(() => liveSurfaceListSchema.parse([{ ...first, label: 'two\nlines' }])).toThrow()
    expect(() => liveSurfaceListSchema.parse([{ ...first, extra: true }])).toThrow()
  })

  test('the items are made from what each scene has; an entry needing another Module is left out, one without a source is refused', () => {
    // Stored scenes of the parts of a shipped one: a plant, a grid and an area of weather, each as World's plugins play it.
    const { arranged, told } = builtinScenes.find(scene => scene.arranged.id === 'halden-normal-operation')!
    const { events: _events, connections: _connections, opens: _opens, ...shipped } = arranged
    const part = (id: string, label: string) => { const { parts: _within, ...thing } = shipped.parts[id]!; return { ...thing, label } }
    const scene = (id: string, label: string, parts: StoredScene['arranged']['parts'], more: { readonly map?: boolean; readonly roles?: StoredScene['arranged']['roles'] } = {}): StoredScene => ({
      arranged: { ...shipped, id, label, parts, ...(more.map !== false && { opens: { lon: 0, lat: 0, zoom: 5 } }), ...(more.roles !== undefined && { roles: more.roles }) },
      told,
    })
    const sources = [
      scene('a-two-plants', 'Somewhere: two plants and two grids', {
        'x-3': part('halden-1', 'X Unit 3'), 'reference': part('halden-1', 'Reference plant'),
        'grid-north': part('halden-four-unit', 'North'), 'grid-south': part('halden-four-unit', 'South'),
        'rain': part('halden-shower', 'Rain'),
      }),
      scene('b-planning', 'Planning only', {}),
      scene('c-no-map', 'Crème brûlée · a long title that runs on and on', {}, { map: false }),
    ]
    const items = liveSurfaceItemsFor([{ preparedId: 'a-two-plants' }, { preparedId: 'b-planning', requiresModules: ['planning'] }, { preparedId: 'c-no-map' }], sources, worldForm)
    expect(items.map(item => item.scene)).toEqual(['a-two-plants', 'c-no-map'])
    expect(items[0]!.views.map(view => [view.id, view.label, view.surface])).toEqual([
      ['dashboard', 'Dashboard', 'display:dashboard'],
      ['unit-3', 'Unit 3 overview', 'display:x-3'],
      ['unit-reference', 'Reference plant overview', 'display:reference'],
      ['procedures-3', 'Unit 3 procedures', 'procedures:x-3'],
      ['procedures-reference', 'Reference plant procedures', 'procedures:reference'],
      ['grid-1', 'Grid 1 overview', 'display:grid-north'],
      ['grid-2', 'Grid 2 overview', 'display:grid-south'],
      ['map', 'Map', 'map:scene'],
    ])
    expect(items[1]!.views.map(view => view.id)).toEqual(['dashboard'])
    // A plant of another plugin is offered as every plant is.
    expect(liveSurfaceItemsFor([{ preparedId: 'lfr-01' }], shippedScenes, worldForm)[0]!.views.map(view => [view.label, view.surface])).toEqual([
      ['Dashboard', 'display:dashboard'], ['LFR-01 overview', 'display:lfr-unit'], ['LFR-01 procedures', 'procedures:lfr-unit'], ['Map', 'map:scene'],
    ])
    expect(() => liveSurfaceItemsFor([{ preparedId: 'missing' }], sources, worldForm)).toThrow('is not bundled')
    expect(() => liveSurfaceItemsFor([{ preparedId: 'r' }], [scene('r', 'Roles: a game', {}, { roles: { red: { label: 'Red' } } })], worldForm)).toThrow('declares roles')
  })

  test('a screen\'s scene and view map to the surface it shows, or to the sentence it shows instead; a scene not listed has its dashboard', () => {
    expect(lookUpLiveSurface(liveSurfaceItems, 'halden-offsite-power-restoration', 'map')).toMatchObject({ kind: 'view', view: { surface: 'map:scene' } })
    expect(lookUpLiveSurface(liveSurfaceItems, 'halden-offsite-power-restoration', null)).toMatchObject({ kind: 'view', view: { id: 'dashboard' } })
    expect(lookUpLiveSurface(liveSurfaceItems, 'halden-offsite-power-restoration', 'nope')).toEqual({ kind: 'refused', reason: 'Halden: loss of offsite power has no view of this name.' })
    const own = crypto.randomUUID()
    expect(lookUpLiveSurface(liveSurfaceItems, own, null)).toMatchObject({ kind: 'view', view: { id: 'dashboard', surface: 'display:dashboard' } })
    expect(lookUpLiveSurface(liveSurfaceItems, own, 'map')).toEqual({ kind: 'refused', reason: 'This scene has no view of this name.' })
  })
})
