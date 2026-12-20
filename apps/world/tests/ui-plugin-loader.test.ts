import { describe, expect, test } from 'bun:test'
import { worldPlugins } from '../src/app-assembly.ts'
import { knownUiPluginIds, loadActivePluginViews, loadUiPlugin } from '../src/ui/plugin-loader.ts'

describe('UI scene plugin loading', () => {
  test('loads only the plugins declared by a scene', async () => {
    const plugin = await loadActivePluginViews(['process-plant'])

    expect(plugin.pluginIds).toEqual(['process-plant'])
    expect(plugin.presentation.categories.map(category => category.id)).toEqual(['process-plants'])
    expect(plugin.presentation.categories.map(category => category.id)).not.toContain('weather')
    expect(plugin.creation?.createObjectTypes ?? []).toEqual([])
    expect(plugin.surfacePanels).toEqual([])
  })

  test('combines scene plugins in declared order', async () => {
    const plugin = await loadActivePluginViews(['process-plant', 'weather'])

    expect(plugin.pluginIds).toEqual(['process-plant', 'weather'])
    expect(plugin.presentation.categories.map(category => category.id)).toEqual(['process-plants', 'weather'])
    expect(plugin.creation?.createObjectTypes.map(type => type.id).sort()).toEqual([
      'weather_area',
      'weather_probe',
    ].sort())
  })

  test('rejects unknown and duplicate scene plugin ids visibly', async () => {
    await expect(loadUiPlugin('missing')).rejects.toThrow('scene references unknown UI plugin: missing')
    await expect(loadActivePluginViews(['weather', 'weather']))
      .rejects.toThrow('scene declares duplicate plugins: weather')
  })

  test('has one reviewed lazy loader for every assembled World plugin', () => {
    expect(knownUiPluginIds).toEqual(worldPlugins.map(plugin => plugin.descriptor.id).sort())
  })

  test('publishes the same plugin identity through server and browser assemblies', async () => {
    for (const plugin of worldPlugins) {
      expect((await loadUiPlugin(plugin.descriptor.id)).descriptor).toEqual(plugin.descriptor)
    }
  })

  test('heavy browser views do not masquerade as complete server plugins', async () => {
    // A plugin whose server definition is already browser-safe loads as itself.
    const heavyViews = (await Promise.all(worldPlugins.map(async plugin => ({ plugin, view: await loadUiPlugin(plugin.descriptor.id) }))))
      .filter(({ plugin, view }) => view !== plugin)
    expect(heavyViews.map(({ plugin }) => plugin.descriptor.id)).toEqual(expect.arrayContaining(['process-plant', 'electric-grid']))
    for (const { view } of heavyViews) {
      expect(Object.hasOwn(view, 'sceneConfigSchema')).toBe(false)
      expect(Object.hasOwn(view, 'scene')).toBe(false)
    }
  })
})
