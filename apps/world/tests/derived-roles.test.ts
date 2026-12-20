import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { sceneRolesOf, viewerForRoleSet, type SceneRole } from '../src/core/model/index.ts'
import type { PluginSceneConfigContext, WorldPlugin } from '../src/core/plugins/protocol.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { fixtureConfigSchema } from './fixtures/fixture-plugin.ts'
import { compileWithRolePlugins, declaredPresets, declaredRoles, openScene, roleAwareFixturePlugin, roleScene, sidedScene } from './fixtures/role-scenes.ts'

/**
 * A role-aware fixture plugin deriving one operator role per crew its authority
 * names, listed under one category; a test may make it derive more.
 */
const derivingPlugin = (extra: ReadonlyArray<SceneRole> = [], seen: Array<PluginSceneConfigContext> = []): WorldPlugin => ({
  ...roleAwareFixturePlugin,
  sceneRoles: (config, context) => {
    const crews = [...new Set((fixtureConfigSchema.parse(config).authority ?? []).flatMap(entry => entry.crews))]
    return [
      ...crews.map(crew => ({
        id: `crew:${crew}`,
        label: `Crew ${crew}`,
        class: 'operator' as const,
        category: 'Crews',
        ...(context.sides.length === 0 ? {} : { sees: [context.sides[0]!.id] }),
      })),
      ...extra,
    ]
  },
  validateSceneConfig: (config, context) => {
    seen.push(context)
    return roleAwareFixturePlugin.validateSceneConfig!(config, context)
  },
})

const withCrews = (authority: ReadonlyArray<{ readonly roleId: string; readonly crews: ReadonlyArray<string> }>, roles: NonNullable<StoredScene['arranged']['roles']> = {}): StoredScene =>
  ({ ...roleScene, arranged: { ...roleScene.arranged, conditions: { ...roleScene.arranged.conditions, authority }, roles: { ...roleScene.arranged.roles, ...roles } } })

const issueOf = async (compiling: Promise<unknown>): Promise<{ readonly path: ReadonlyArray<PropertyKey>; readonly message: string }> => {
  const error = await compiling.then(() => null, (caught: unknown) => caught)
  if (!(error instanceof z.ZodError)) throw new Error(`expected a refused scene, got ${String(error)}`)
  return error.issues[0]!
}

describe('Roles a plugin derives at compile', () => {
  test('join the declared roles after them, carry their category, and are what the plugin\'s own config check reads', async () => {
    const contexts: PluginSceneConfigContext[] = []
    const source = withCrews([{ roleId: 'dispatch', crews: ['alpha', 'bravo'] }, { roleId: 'crew:alpha', crews: ['alpha'] }])
    const compiled = await compileWithRolePlugins(source, [derivingPlugin([], contexts)])
    const derived: ReadonlyArray<SceneRole> = [
      { id: 'crew:alpha', label: 'Crew alpha', class: 'operator', category: 'Crews' },
      { id: 'crew:bravo', label: 'Crew bravo', class: 'operator', category: 'Crews' },
    ]
    expect(compiled.roles).toEqual([...declaredRoles, ...derived])
    // Presets stay declared, and the scene's declaration holds the derived roles like any other.
    expect(sceneRolesOf(compiled)).toEqual({ roles: [...declaredRoles, ...derived], presets: [...declaredPresets] })
    // Authority naming a derived role passes the plugin's check, which receives every role.
    expect(contexts.map(context => context.roles.map(role => role.id))).toEqual([['dispatch', 'field', 'control', 'crew:alpha', 'crew:bravo']])
    expect(viewerForRoleSet(sceneRolesOf(compiled)!, ['crew:bravo', 'dispatch'])).toEqual({ roleIds: ['dispatch', 'crew:bravo'], class: 'operator', sees: 'all' })
  })

  test('see what the plugin gives them in a sided scene, checked like declared roles', async () => {
    // Its authority names the crews alpha (Red) and bravo (Blue); this plugin lets each crew role see the first side.
    const sided = sidedScene('n1')
    const compiled = await compileWithRolePlugins(sided, [derivingPlugin()])
    expect(compiled.roles?.slice(-2)).toEqual([
      { id: 'crew:alpha', label: 'Crew alpha', class: 'operator', category: 'Crews', sees: ['red'] },
      { id: 'crew:bravo', label: 'Crew bravo', class: 'operator', category: 'Crews', sees: ['red'] },
    ])
    // A derived role that breaks the rules of what a role sees is refused at its plugin's configuration, naming it.
    const unseen = await issueOf(compileWithRolePlugins(sided, [derivingPlugin([{ id: 'crew:ghost', label: 'Ghost', class: 'operator' }])]))
    expect(unseen.path).toEqual(['plugins', 'fixture', 'config'])
    expect(unseen.message).toBe('derived_role_invalid: plugin fixture derives the role crew:ghost, which breaks a role rule: role_sees_required: role crew:ghost must declare what it sees in a scene with sides: \'all\' or the sides whose picture it plays')
    const elsewhere = await issueOf(compileWithRolePlugins(sided, [derivingPlugin([{ id: 'crew:far', label: 'Far', class: 'operator', sees: ['green'] }])]))
    expect([elsewhere.path, elsewhere.message]).toEqual([['plugins', 'fixture', 'config'], 'derived_role_invalid: plugin fixture derives the role crew:far, which breaks a role rule: role crew:far sees an undeclared side: green'])
    const unsided = await issueOf(compileWithRolePlugins(withCrews([{ roleId: 'dispatch', crews: ['alpha'] }]), [derivingPlugin([{ id: 'crew:red', label: 'Red', class: 'operator', sees: ['red'] }])]))
    expect([unsided.path, unsided.message]).toEqual([['plugins', 'fixture', 'config'], 'derived_role_invalid: plugin fixture derives the role crew:red, which breaks a role rule: role crew:red declares sees, but the scene declares no sides: without sides every role sees everything'])
  })

  test('refuse a role that is no valid role at all, at the plugin\'s configuration and naming it', async () => {
    const source = withCrews([{ roleId: 'dispatch', crews: ['alpha'] }])
    const blank = await issueOf(compileWithRolePlugins(source, [derivingPlugin([{ id: 'crew:blank', label: ' ', class: 'operator' }])]))
    expect(blank.path).toEqual(['plugins', 'fixture', 'config'])
    expect(blank.message).toStartWith('derived_role_invalid: plugin fixture derives the role crew:blank, which is not a valid role: label ')
  })

  test('are bundled by a preset only as things a person may play; a preset id may not repeat one', async () => {
    const authority = [{ roleId: 'dispatch', crews: ['alpha', 'bravo'] }]
    // A preset plays roles of the scene, or things a person may play (a dispatch group, groups.test.ts). A role a plugin
    // derives from its configuration alone is neither, so the scene cannot name it, and a preset naming it is refused as
    // the scene is saved.
    const crews = withCrews(authority, { crews: { label: 'All crews', plays: ['dispatch', 'crew:alpha', 'crew:bravo'] } })
    expect(await compileWithRolePlugins(crews, [derivingPlugin()]).then(() => 'compiled', (error: Error) => error.message))
      .toContain('roles.crews: plays is a list of other roles, or of things a person may play')
    // A preset's id may not repeat a derived role's id either.
    const clash = await issueOf(compileWithRolePlugins(withCrews(authority, { relief: { label: 'Relief', plays: ['dispatch'] } }), [derivingPlugin([{ id: 'relief', label: 'Relief', class: 'operator' }])]))
    expect([clash.path, clash.message]).toEqual([['rolePresets', 1, 'id'], 'role preset id is already a role id: relief'])
  })

  test('refuse a controller and an id already taken, at the plugin\'s configuration', async () => {
    const source = withCrews([{ roleId: 'dispatch', crews: ['alpha'] }])
    const controller = await issueOf(compileWithRolePlugins(source, [derivingPlugin([{ id: 'crew:boss', label: 'Boss', class: 'controller' }])]))
    expect(controller.path).toEqual(['plugins', 'fixture', 'config'])
    expect(controller.message).toStartWith('derived_role_not_operator: plugin fixture derives the controller role crew:boss')
    const repeated = await issueOf(compileWithRolePlugins(source, [derivingPlugin([{ id: 'field', label: 'Field again', class: 'operator' }])]))
    expect(repeated.path).toEqual(['plugins', 'fixture', 'config'])
    expect(repeated.message).toStartWith('duplicate_role: plugin fixture derives the role field')
    const twice = await issueOf(compileWithRolePlugins(source, [derivingPlugin([{ id: 'crew:alpha', label: 'Crew alpha', class: 'operator' }])]))
    expect(twice.message).toStartWith('duplicate_role: plugin fixture derives the role crew:alpha')
  })

  test('are never asked for in open mode, which stays without roles', async () => {
    let asked = 0
    const plugin: WorldPlugin = { ...roleAwareFixturePlugin, sceneRoles: () => { asked += 1; return [{ id: 'crew:alpha', label: 'Crew alpha', class: 'operator' }] } }
    const compiled = await compileWithRolePlugins(openScene, [plugin])
    expect([asked, sceneRolesOf(compiled)]).toEqual([0, null])
  })
})
