// The monitor's share of a scene both ways (scene-share.ts): the configuration its plugin reads from a scene's things, and
// the things its panel writes back from a configuration.
import { expect, test } from 'bun:test'
import type { Scene } from '@shared/components'
import { worldPlugins } from '../../app-assembly.ts'
import { sceneConfigs } from '../../core/scenes/compile.ts'
import { formGiven, playersOf } from '../../core/scenes/components.ts'
import { situationConfigSchema, situationPluginId } from '../../engines/monitor/laws/model.ts'
import { arrangedWith } from './scene-share.ts'

const form = formGiven(worldPlugins)
const scene: Scene = {
  format: 'scene/1', id: 'monitor-share', label: 'Monitor share', conditions: { date: '2026-01-01T00:00:00.000Z' },
  parts: {
    halden: { is: 'watched-area', label: 'Halden', set: { bounds: [11.3, 59.0, 11.5, 59.2] } },
    news: { is: 'feed', label: 'News', set: { adapter: 'rss', url: 'https://example.com/feed', enabled: false, intervalSeconds: 600, retentionHours: 12 } },
    area: { is: 'weather-area', label: 'Weather', at: { lon: 11.4, lat: 59.1 } },
  },
}
const players = playersOf(scene, form)
const configOf = (arranged: Scene) => situationConfigSchema.parse(sceneConfigs(arranged, {}, form).pluginConfigs[situationPluginId])

test('the panel writes back what the plugin read: the same configuration, and nothing else of the scene changes', () => {
  const config = configOf(scene)
  expect([config.sources.map(source => source.id), config.areas.map(area => area.id)]).toEqual([['news'], ['halden']])
  const back = arrangedWith(scene, config, players, situationPluginId)
  expect(configOf(back)).toEqual(config)
  expect(back.parts.area).toEqual(scene.parts.area)
  expect(arrangedWith(back, config, players, situationPluginId)).toEqual(back)
})

test('an entry renamed relabels its thing, a new one is a thing of the component the monitor plays as its word, one removed goes', () => {
  const config = configOf(scene), [news] = config.sources
  const edited = { ...config, sources: [{ ...news!, name: 'Local news' }, { ...news!, id: 'more', name: 'More news' }], areas: [] }
  const back = arrangedWith(scene, edited, players, situationPluginId)
  expect(Object.keys(back.parts).sort()).toEqual(['area', 'more', 'news'])
  expect([back.parts.news!.label, back.parts.more!.is]).toEqual(['Local news', 'feed'])
  expect(configOf(back)).toEqual(situationConfigSchema.parse(edited))
})

test('a thing of a kept setting is the monitor\'s too: it keeps its kept setting, a new entry is a thing of the component, and one removed goes', () => {
  const { is, set } = scene.parts.news!
  const kept: Scene = { ...scene, types: { 'local-feed': { is, set: set! } }, parts: { ...scene.parts, local: { is: 'local-feed', label: 'Local' } } }
  const config = configOf(kept), who = playersOf(kept, form), [news, local] = config.sources
  expect([news!.id, local]).toEqual(['news', { ...news!, id: 'local', name: 'Local' }])
  const edited = { ...config, sources: [news!, { ...local!, name: 'Local news' }, { ...local!, id: 'more', name: 'More news' }] }
  const back = arrangedWith(kept, edited, who, situationPluginId)
  expect([back.parts.local!.is, back.parts.local!.label, back.parts.more!.is, back.types]).toEqual(['local-feed', 'Local news', is, kept.types])
  expect(configOf(back)).toEqual(situationConfigSchema.parse(edited))
  expect(arrangedWith(kept, { ...config, sources: [news!] }, who, situationPluginId).parts).toEqual(arrangedWith(scene, configOf(scene), players, situationPluginId).parts)
})

test('an entry of the name of another thing of the scene is refused, naming it', () => {
  const config = configOf(scene)
  expect(() => arrangedWith(scene, { ...config, areas: [{ ...config.areas[0]!, id: 'area' }] }, players, situationPluginId)).toThrow('area: the scene has another thing of this name')
})
