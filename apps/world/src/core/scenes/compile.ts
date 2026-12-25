// A scene compiled into what a scene begins from (FORM-NATIVE plan 1, step 3). It is checked with the library
// and the plugins first (faults), so a scene with a fault never begins. Each thing is made by the plugin that plays it
// (PluginSceneSupport.make) from its settings in force, after the things it points at and stands in; each plugin's
// configuration is the conditions it owns with what its share of the scene says (config); and each event becomes the
// capabilities World's timeline invokes, through the plugin whose thing it is (act).
import { behind, faults, inForce, player, refs, type Act, type Scene, type Thing, type Things } from '@shared/components'
import { z } from 'zod'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import { deleteObjectCommandKind } from '../model/commands.ts'
import {
  compiledSceneSchema,
  electricalConnectionSpecSchema,
  electricalPortFromObject,
  geoPointFromLonLat,
  roleDeclarationIssues,
  roleSeesIssues,
  sceneRolePresetSchema,
  sceneRoleSchema,
  sceneSideSchema,
  type CompiledScene,
  type ElectricalConnectionDefinition,
  type IsoTimestamp,
  type ObjectId,
  type OperationalObject,
  type SceneRole,
  type SceneRolePreset,
  type SceneSide,
  type StartingView,
} from '../model/index.ts'
import { issueParams } from '../model/compiled-scene.ts'
import type { PluginRole, PluginSceneAction, PluginSceneKind, PluginSceneShare, PluginSceneThing, WorldPlugin } from '../plugins/protocol.ts'
import { createSceneRuntimeResolver } from '../scenes/runtime-resolver.ts'
import { formGiven } from './components.ts'
import type { FormGiven, Texts } from './form.ts'
import { sceneFormRefusal, textsOf, type SceneFault, type StoredScene } from './stored.ts'
import { fieldsOf, lacking } from './words.ts'

type Raw = Record<string, unknown>
type Issue = { readonly code: 'custom'; readonly path: Array<string | number>; readonly message: string; readonly params?: { readonly code: string } }
/** Why a plugin refuses something of a scene, in its own words. */
const whyOf = (error: unknown): string =>
  error instanceof z.ZodError ? error.issues.map(issue => `${issue.path.map(String).join('.')}: ${issue.message}`).join('; ') : error instanceof Error ? error.message : String(error)
const refused = (issues: ReadonlyArray<Issue>): void => { if (issues.length > 0) throw new z.ZodError([...issues]) }

const compileElectricalConnections = (
  specs: ReadonlyArray<z.output<typeof electricalConnectionSpecSchema>>,
  objects: ReadonlyMap<ObjectId, OperationalObject>,
): ReadonlyArray<ElectricalConnectionDefinition> => specs.map(spec => {
  const systemObject = objects.get(spec.system.objectId)
  if (!systemObject) throw new Error(`electrical connection ${spec.id} references unknown system object: ${spec.system.objectId}`)
  const networkObject = objects.get(spec.network.objectId)
  if (!networkObject) throw new Error(`electrical connection ${spec.id} references unknown network object: ${spec.network.objectId}`)
  const systemPort = electricalPortFromObject(systemObject, spec.system.portId)
  if (!systemPort) throw new Error(`electrical connection ${spec.id} references unknown system port: ${spec.system.objectId}:${spec.system.portId}`)
  if (systemPort.role !== 'system') throw new Error(`electrical connection ${spec.id} system endpoint is not a system port: ${spec.system.objectId}:${spec.system.portId}`)
  const networkPort = electricalPortFromObject(networkObject, spec.network.portId)
  if (!networkPort) throw new Error(`electrical connection ${spec.id} references unknown network port: ${spec.network.objectId}:${spec.network.portId}`)
  if (networkPort.role !== 'network') throw new Error(`electrical connection ${spec.id} network endpoint is not a network port: ${spec.network.objectId}:${spec.network.portId}`)
  if (Math.abs(systemPort.nominalKv - networkPort.nominalKv) > 0.001) {
    throw new Error(`electrical connection ${spec.id} voltage mismatch: ${systemPort.nominalKv} kV and ${networkPort.nominalKv} kV`)
  }
  return {
    ...spec,
    nominalKv: systemPort.nominalKv,
    maximumSystemExportMw: Math.min(systemPort.maximumExportMw, networkPort.maximumImportMw),
    maximumSystemImportMw: Math.min(systemPort.maximumImportMw, networkPort.maximumExportMw),
    ...(systemPort.inertiaSeconds === undefined ? {} : { systemInertiaSeconds: systemPort.inertiaSeconds }),
  }
})

/** A refusal of what a plugin derived or holds, at that plugin's configuration. */
const configIssue = (plugin: WorldPlugin, code: string, message: string): Issue =>
  ({ code: 'custom', path: ['plugins', plugin.descriptor.id, 'config'], message: `${code}: plugin ${plugin.descriptor.id} ${message}`, params: { code } })

/** A scene that declares roles admits only plugins that accept the role obligations (WorldPlugin.roleAware). */
const assertRolePlugins = (roles: ReadonlyArray<SceneRole> | undefined, plugins: ReadonlyArray<WorldPlugin>): void => {
  if (roles === undefined) return
  refused(plugins.filter(plugin => plugin.roleAware !== true).map(plugin => ({
    code: 'custom' as const,
    path: ['plugins', plugin.descriptor.id, 'id'],
    message: `role_scene_plugin_not_role_aware: plugin ${plugin.descriptor.id} is not role-aware, so it cannot run in a scene that declares roles`,
    params: { code: 'role_scene_plugin_not_role_aware' },
  })))
}

/** A role a plugin derived, and the plugin. */
interface DerivedRole { readonly plugin: WorldPlugin; readonly role: SceneRole }

/**
 * The scene's roles: those the scene declares, then the operator roles each plugin derives from its parsed configuration
 * (WorldPlugin.sceneRoles), in the scene's plugin order. A scene without roles is open mode and gets none. A derived
 * role must be a valid role (`derived_role_invalid`), an operator role (`derived_role_not_operator`) and have an id no
 * other role has (`duplicate_role`); each is refused at its plugin's configuration. What it sees is checked after the
 * plugin's own configuration check (`assertDerivedRoles`), which says more precisely what is wrong.
 */
const sceneRolesFor = (declared: ReadonlyArray<SceneRole> | undefined, sides: ReadonlyArray<SceneSide>, plugins: ReadonlyArray<WorldPlugin>, pluginConfigs: Raw): { readonly roles: ReadonlyArray<SceneRole>; readonly derived: ReadonlyArray<DerivedRole> } | undefined => {
  if (declared === undefined) return undefined
  const roles: SceneRole[] = [...declared], derived: DerivedRole[] = [], issues: Issue[] = []
  for (const plugin of plugins) {
    for (const candidate of plugin.sceneRoles?.(pluginConfigs[plugin.descriptor.id], { sides }) ?? []) {
      const parsed = sceneRoleSchema.safeParse(candidate)
      if (!parsed.success) {
        const named = typeof (candidate as { readonly id?: unknown }).id === 'string' ? ` ${(candidate as { readonly id: string }).id}` : ''
        issues.push(configIssue(plugin, 'derived_role_invalid', `derives the role${named}, which is not a valid role: ${parsed.error.issues.map(issue => `${issue.path.join('.') || 'role'} ${issue.message}`).join('; ')}`))
        continue
      }
      const role = parsed.data
      if (role.class !== 'operator') issues.push(configIssue(plugin, 'derived_role_not_operator', `derives the ${role.class} role ${role.id}; a plugin derives operator roles only, and controller roles stay declared`))
      else if (roles.some(known => known.id === role.id)) issues.push(configIssue(plugin, 'duplicate_role', `derives the role ${role.id}, which the scene declares or another plugin derives already`))
      else { roles.push(role); derived.push({ plugin, role }) }
    }
  }
  refused(issues)
  return { roles, derived }
}

/**
 * The scene's roles, once each plugin has checked its configuration: what each derived role sees follows the role rules
 * (`derived_role_invalid`, at its plugin's configuration), and every role a preset names is a declared or a derived role.
 */
const assertDerivedRoles = (sceneRoles: { readonly roles: ReadonlyArray<SceneRole>; readonly derived: ReadonlyArray<DerivedRole> }, presets: ReadonlyArray<SceneRolePreset> | undefined, sides: ReadonlyArray<SceneSide> | undefined): void => {
  refused(sceneRoles.derived.flatMap(({ plugin, role }) => roleSeesIssues(role, sides).map(issue =>
    configIssue(plugin, 'derived_role_invalid', `derives the role ${role.id}, which breaks a role rule: ${issue.message}`))))
  refused(roleDeclarationIssues(sceneRoles.roles, presets, sides, 'complete').map(issue => ({ code: 'custom' as const, path: [...issue.path], message: issue.message, ...issueParams(issue) })))
}

/** Each plugin's own check of its parsed configuration against the scene's roles, derived ones included, and sides. */
const assertPluginConfigs = (plugins: ReadonlyArray<WorldPlugin>, cast: SceneCast, pluginConfigs: Raw, roles: ReadonlyArray<SceneRole> | undefined, sides: ReadonlyArray<SceneSide>): void => {
  const context = { roles: roles ?? [], sides }
  refused(plugins.flatMap(plugin => (plugin.validateSceneConfig?.(pluginConfigs[plugin.descriptor.id], context) ?? []).map(issue => ({
    code: 'custom' as const,
    path: saidAt(cast, plugin, pluginConfigs[plugin.descriptor.id], issue.path),
    message: issue.message,
    ...(issue.code === undefined ? {} : { params: { code: issue.code } }),
  }))))
}

const startingView = (center: readonly [number, number], zoom: number, plugins: ReadonlyArray<WorldPlugin>): StartingView => {
  const layers = [...new Set(['objects', 'routes', 'highlights', ...plugins.flatMap(plugin => plugin.presentation.mapFeatureLayers ?? [])])]
  const categories = plugins.flatMap(plugin => plugin.presentation.categories)
  return {
    map: { center: geoPointFromLonLat(center[0], center[1]), zoom, layers },
    rail: {
      sections: categories
        .filter(category => category.rail !== false)
        .map(category => ({ categoryId: category.id, visible: true, collapsed: false, visibleFields: [] })),
    },
  }
}

/** Where a thing stands on the earth, as [longitude, latitude]; none for a thing placed otherwise, or not at all. */
const lonLatOf = (at: Thing['at']): readonly [number, number] | undefined =>
  at !== undefined && 'lon' in at && typeof at.lon === 'number' && typeof at.lat === 'number' ? [at.lon, at.lat] : undefined

/** A thing of a scene with the plugin that plays it, as what, and where the scene says it. */
export interface Played { readonly plugin: WorldPlugin; readonly role: PluginRole; readonly where: string; readonly thing: PluginSceneThing }
/** A kind of thing of a scene with the plugin that plays it. */
export interface PlayedKind { readonly plugin: WorldPlugin; readonly kind: PluginSceneKind }

/** A scene's things and kinds of thing, each as the plugin that plays it is given it. */
export interface SceneCast {
  /** Its things, each one's parts after it. */
  readonly things: ReadonlyArray<Played>
  /** The things its events add, made when they come, by where the scene says it: a name is free again once its thing is gone. */
  readonly added: ReadonlyMap<string, Played>
  /** Its kept settings. */
  readonly kept: ReadonlyArray<PlayedKind>
  /** The components its things name without a kept setting, in the order first named, and its things' own kinds. */
  readonly named: ReadonlyArray<PlayedKind>
  /** The plugin of this id; none here: refused, at `where`. */
  readonly pluginNamed: (id: string, where: string) => WorldPlugin
}

/** Who plays what in a scene, read with `form`: each thing with its settings in force. Those no plugin plays are refused
 *  together. */
export const sceneCast = (scene: Scene, form: FormGiven): SceneCast => {
  const byId = new Map(form.plugins.map(plugin => [plugin.descriptor.id, plugin]))
  const pluginNamed = (id: string, where: string): WorldPlugin => {
    const plugin = byId.get(id)
    if (plugin === undefined) throw sceneFormRefusal([{ code: 'no-plugin', text: `${where}: there is no plugin ${id} here` }])
    return plugin
  }
  const unplayed: SceneFault[] = []
  const playedAs = (is: string, where: string): { readonly plugin: WorldPlugin; readonly role: PluginRole } | undefined => {
    const component = behind(scene, { is }).is, found = player(form.library, component, form.formPlugins)
    if (found === undefined || 'finding' in found) {
      unplayed.push(found === undefined ? { code: 'not-played', text: `${where}: no plugin here plays ${component}` } : { code: found.finding.code, text: `${where}: ${found.finding.text}` })
      return undefined
    }
    const plugin = pluginNamed(found.player.id, where)
    return { plugin, role: plugin.plays![found.role]! }
  }
  // A kind holds what `of` holds in force. Its label is its kept setting's, else its component's.
  const kindOf = (id: string, of: Pick<Thing, 'is' | 'set'>, plugin: WorldPlugin, as: string, set: Thing['set'], own?: string): PlayedKind => {
    const held = inForce(scene, of, form.answers), label = own ?? scene.types?.[of.is]?.label ?? form.library.comps.get(held.is)?.label
    return { plugin, kind: { id, is: held.is, ...(label !== undefined && { label }), as, set: set ?? {}, inForce: held.set } }
  }
  const named = new Map<string, PlayedKind>(), taken = new Set([...form.library.comps.keys(), ...Object.keys(scene.types ?? {})])
  // The name of a thing's own kind: what it is made from, with a number after it, so that the kind of a thing an event
  // brings says nothing of it. A thing that is nothing but a kind (a kind of load) gives it its own name, as others name it so.
  const ownKind = (id: string): string => {
    let name = id
    for (let n = 2; taken.has(name); n++) name = `${id.slice(0, 120)}:${n}`
    taken.add(name)
    return name
  }
  const thingOf = (id: string, t: Thing, where: string, within?: string): Played | undefined => {
    const played = playedAs(t.is, where)
    if (played === undefined) return undefined
    const { plugin, role } = played, at = lonLatOf(t.at), own = role.own?.shape
    const words = (its: boolean) => Object.fromEntries(Object.entries(t.set ?? {}).filter(([word]) => (own === undefined || Object.hasOwn(own, word)) === its))
    const ofKind = words(false), isKind = own !== undefined && Object.keys(own).length === 0
    const is = isKind ? ownKind(id) : Object.keys(ofKind).length === 0 ? t.is : ownKind(t.is)
    if (is !== t.is) named.set(is, kindOf(is, { is: t.is, set: ofKind }, plugin, role.as, ofKind, isKind ? t.label : undefined))
    return {
      plugin, role, where,
      thing: {
        id, is, ...(t.label !== undefined && { label: t.label }), ...(at !== undefined && { at }), as: role.as,
        set: words(true), inForce: inForce(scene, t, form.answers).set, ...(within !== undefined && { in: within }),
      },
    }
  }
  const things: Played[] = []
  const stand = (parts: Things, within?: string, at = 'parts') => {
    for (const [id, t] of Object.entries(parts)) {
      const x = thingOf(id, t, `${at}.${id}`, within)
      if (x !== undefined) things.push(x)
      if (t.parts !== undefined) stand(t.parts, id, `${at}.${id}.parts`)
    }
  }
  stand(scene.parts)
  const added = new Map<string, Played>()
  for (const [event, happening] of Object.entries(scene.events ?? {})) {
    happening.do.forEach((act, index) => {
      if ('add' in act) for (const [id, t] of Object.entries(act.add)) {
        const where = `events.${event}.do.${index}.add.${id}`, x = thingOf(id, t, where)
        if (x !== undefined) added.set(where, { ...x, thing: { ...x.thing, added: true } })
      }
    })
  }
  const kept = Object.entries(scene.types ?? {}).flatMap(([id, k]) => { const played = playedAs(id, `types.${id}`); return played === undefined ? [] : [kindOf(id, { is: id }, played.plugin, played.role.as, k.set)] })
  if (unplayed.length > 0) throw sceneFormRefusal(unplayed)
  for (const { plugin, thing } of [...things, ...added.values()]) {
    if (scene.types?.[thing.is] === undefined && !named.has(thing.is)) named.set(thing.is, kindOf(thing.is, { is: thing.is }, plugin, thing.as, undefined))
  }
  return { things, added, kept, named: [...named.values()], pluginNamed }
}

/** Where a scene says what is wrong at `path` of a plugin's configuration: a condition the plugin owns is the scene's; an
 *  entry of a list that is called as one of the plugin's kinds (PluginRole.own), or as one of its other things, is that kind
 *  or thing; the rest is the configuration's. */
const saidAt = ({ things, added, kept }: SceneCast, plugin: WorldPlugin, config: unknown, path: ReadonlyArray<PropertyKey>): Array<string | number> => {
  if (plugin.conditions !== undefined && Object.hasOwn(fieldsOf(plugin.conditions), path[0] ?? '')) return ['conditions', ...path as ReadonlyArray<string | number>]
  const [list, index, word, ...rest] = path as ReadonlyArray<string | number>, id = (config as Record<string, Array<{ readonly id?: unknown }>> | undefined)?.[list!]?.[index as number]?.id
  const ours = [...things, ...added.values()].filter(x => x.plugin === plugin)
  const kind = kept.some(x => x.plugin === plugin && x.kind.id === id) ? `types.${id}` : ours.find(x => x.role.own !== undefined && x.thing.is === id)?.where
  const thing = ours.find(x => x.role.own === undefined && x.thing.id === id)?.where
  if ((kind === undefined) === (thing === undefined)) return ['plugins', plugin.descriptor.id, 'config', ...path as ReadonlyArray<string | number>]
  return [(kind ?? thing)!, ...word === undefined ? [] : word === 'label' ? [word] : ['set', word], ...rest]
}

/** What each thing, placed or added, lacks or has that its plugin cannot read, by what the plugin declares of its role
 *  (PluginRole): a word it needs and nothing gives, a value its schema refuses, its place. Refused together, each where the
 *  scene says it, before anything is made of them. */
const refuseUnfit = ({ things, added }: SceneCast): void => {
  const unfit = [...things, ...added.values()].flatMap(({ role, thing, where }): SceneFault[] => {
    const lacks = role.settings === undefined ? [] : lacking(role.settings, thing.inForce), issues = role.settings?.safeParse(thing.inForce).error?.issues ?? []
    const needs = [...lacks, ...role.at === true && thing.at === undefined ? ['at { lon, lat }'] : []]
    return [
      ...needs.length > 0 ? [{ code: 'needs', text: `${where}: it needs ${needs.join(', ')}` }] : [],
      ...role.at !== true && thing.at !== undefined ? [{ code: 'no-place', text: `${where}.at: it has no place on the map; leave it out` }] : [],
      ...issues.filter(issue => !(issue.path.length === 1 && lacks.includes(String(issue.path[0])))).map(issue => ({ code: issue.code, text: `${[where, 'set', ...issue.path.map(String)].join('.')}: ${issue.message}` })),
    ]
  })
  if (unfit.length > 0) throw sceneFormRefusal(unfit)
}

/** A cue of World's timeline. */
interface SceneCue { readonly id: string; readonly at: { readonly kind: 'after_scene_start'; readonly seconds: number }; readonly title?: string; readonly actions: Raw[] }

/**
 * A scene's events as the cues of World's timeline, in the order they come: each act through the plugin whose thing it
 * is (PluginSceneSupport.act), a thing removed by World itself, and each text said in its place. A tell to a plugin
 * itself that it has no act for invokes its capability of that name with what the tell gives. `made` is what stands at the
 * beginning: of the things placed, only that can be removed.
 */
const sceneCues = (scene: Scene, texts: Texts, cast: SceneCast, made: ReadonlySet<string>): ReadonlyArray<SceneCue> => {
  const via = (plugin: WorldPlugin, act: Act, thing: PluginSceneThing | undefined, where: string): Raw[] => {
    const action: PluginSceneAction | ReadonlyArray<PluginSceneAction> | string | undefined = plugin.scene?.act?.(act, thing)
      ?? ('tell' in act && thing === undefined ? { capabilityId: `world.${plugin.descriptor.id}.${act.tell}`, input: { ...act.with } } : undefined)
    if (action === undefined || typeof action === 'string') throw sceneFormRefusal(`${where}: ${action ?? `${plugin.descriptor.id} has no capability that does this`}`)
    return (Array.isArray(action) ? action : [action]).map(({ capabilityId, input }: PluginSceneAction) => ({ type: 'invoke_capability', capabilityId, input }))
  }
  // What there is when an event comes, by name: the shared form has seen to it that an act speaks of nothing else.
  const there = new Map(cast.things.map(x => [x.thing.id, x]))
  const actions = (act: Act, where: string): Raw[] => {
    if ('remove' in act) return act.remove.map(id => {
      const { plugin, thing } = there.get(id)!, why = plugin.scene?.act?.({ remove: [id] }, thing)
      if (typeof why === 'string') throw sceneFormRefusal(`${where}: ${why}`)
      if (thing.added !== true && !made.has(id)) throw sceneFormRefusal(`${where}: ${id} is part of how the scene is set up; no event can take it away`)
      return { type: 'invoke_capability', capabilityId: deleteObjectCommandKind, input: { objectId: id } }
    })
    if ('add' in act) return Object.keys(act.add).flatMap(id => { const x = cast.added.get(`${where}.add.${id}`)!; there.set(id, x); return via(x.plugin, act, x.thing, where) })
    if ('alter' in act) return Object.entries(act.alter).flatMap(([id, alteration]) => { const x = there.get(id)!; return via(x.plugin, { alter: { [id]: alteration } }, x.thing, where) })
    if ('tell' in act) {
      if (act.to === undefined) return via(cast.pluginNamed(act.by!, where), act, undefined, where)
      const x = there.get(act.to)!
      return via(x.plugin, act, x.thing, where)
    }
    throw sceneFormRefusal(`${where}: no capability does this yet`)
  }
  const cues = new Map<string, SceneCue>()
  const cue = (id: string, at: number, label?: string) => {
    const known = cues.get(id)
    // A text said at an event is said when the event comes, under its label.
    if (known !== undefined && (known.at.seconds !== at || (label !== undefined && label !== known.title))) throw sceneFormRefusal(`told.says: what is said at ${id} says another second or label than ${id} has (${known.at.seconds} s${known.title === undefined ? '' : `, ${known.title}`})`)
    if (known !== undefined) return known
    const made: SceneCue = { id, at: { kind: 'after_scene_start', seconds: at }, ...(label !== undefined && { title: label }), actions: [] }
    cues.set(id, made)
    return made
  }
  for (const [id, happening] of Object.entries(scene.events ?? {}).sort(([, a], [, b]) => a.at - b.at)) cue(id, happening.at, happening.label).actions.push(...happening.do.flatMap((act, index) => actions(act, `events.${id}.do.${index}`)))
  for (const say of texts.says ?? []) cue(say.event, say.at, say.label).actions.splice(say.place, 0, { type: 'show_guidance', guidance: say.guidance })
  // An event that only brings kinds of things, which are the scene's from the beginning, does nothing when it comes.
  return [...cues.values()].filter(known => known.actions.length > 0).sort((a, b) => a.at.seconds - b.at.seconds)
}

/** A scene's faults, refused in one sentence: a scene with one never begins, and nothing is made of it. */
export const refuseFaults = (scene: Scene, form: FormGiven): void => {
  const found = faults(scene, form.answers).filter(finding => finding.level === 'error')
  if (found.length > 0) throw sceneFormRefusal(found.map(({ code, text }) => ({ code, text })))
}

/** The words of the form World does nothing with yet, by the table of the form that has them. */
export const UNREAD = { scene: ['place'], connection: ['via'], add: ['in'], alteration: ['label', 'at'] } as const
/** What the form can say and World does nothing with yet: refused, naming it, so nothing is left out without a word. World
 *  places a thing on the earth, unturned and on its ground, and an event adds a thing without parts. */
const refuseUnread = (scene: Scene): void => {
  const unread: string[] = []
  const said = (table: keyof typeof UNREAD, of: object, where: string) => { for (const word of UNREAD[table]) if ((of as Raw)[word] !== undefined) unread.push(`${where}${word}`) }
  const placed = (things: Things, where: string): void => {
    for (const [id, t] of Object.entries(things)) {
      for (const word of Object.keys(t.at ?? {})) if (word !== 'lon' && word !== 'lat') unread.push(`${where}.${id}.at.${word}`)
      if (t.parts !== undefined) placed(t.parts, `${where}.${id}.parts`)
    }
  }
  said('scene', scene, '')
  placed(scene.parts, 'parts')
  for (const [id, link] of Object.entries(scene.connections ?? {})) said('connection', link, `connections.${id}.`)
  for (const [event, happening] of Object.entries(scene.events ?? {})) happening.do.forEach((act, index) => {
    const where = `events.${event}.do.${index}`
    if ('add' in act) {
      said('add', act, `${where}.`)
      placed(act.add, `${where}.add`)
      for (const [id, t] of Object.entries(act.add)) if (t.parts !== undefined) unread.push(`${where}.add.${id}.parts`)
    }
    if ('alter' in act) for (const [id, alteration] of Object.entries(act.alter)) said('alteration', alteration, `${where}.alter.${id}.`)
  })
  if (unread.length > 0) throw sceneFormRefusal(unread.map(where => ({ code: 'not-read', text: `${where}: World does nothing with it yet` })))
}

/**
 * The plugins of a scene in the order they first take part, by its things, the conditions they own, their kept settings,
 * what they take of the scene, their records and what its events tell them; and each one's configuration, parsed: the
 * conditions it owns, as they are, and what its share of the scene says (PluginSceneSupport.config).
 */
export const sceneConfigs = (scene: Scene, texts: Texts, form: FormGiven, cast: SceneCast = sceneCast(scene, form)): { readonly order: ReadonlyArray<WorldPlugin>; readonly pluginConfigs: Record<string, unknown> } => {
  const { things, kept, named } = cast, plugins = form.plugins
  const order: WorldPlugin[] = [], include = (plugin: WorldPlugin | undefined) => { if (plugin !== undefined && !order.includes(plugin)) order.push(plugin) }
  // What names no plugin here, or one that does not take it, is refused together.
  const unowned: SceneFault[] = []
  const here = (id: string, where: string): WorldPlugin | undefined => {
    const plugin = plugins.find(candidate => candidate.descriptor.id === id)
    if (plugin === undefined) unowned.push({ code: 'no-plugin', text: `${where}: there is no plugin ${id} here` })
    return plugin
  }
  for (const { plugin } of things) include(plugin)
  const owner = new Map<string, WorldPlugin>()
  for (const word of Object.keys(scene.conditions)) {
    if (word === 'date') continue
    const owning = form.formPlugins.find(candidate => candidate.conditions !== undefined && Object.hasOwn(candidate.conditions, word))
    if (owning === undefined) { unowned.push({ code: 'not-owned', text: `conditions.${word}: no plugin here owns it` }); continue }
    const plugin = here(owning.id, `conditions.${word}`)
    if (plugin !== undefined) { owner.set(word, plugin); include(plugin) }
  }
  for (const { plugin } of kept) include(plugin)
  const takers = (what: 'hostility' | 'wording') => plugins.filter(plugin => plugin.scene?.takes?.includes(what) === true)
  const hostility = Object.fromEntries(Object.entries(scene.sides ?? {}).flatMap(([id, side]) => side.hostile === undefined ? [] : [[id, side.hostile]]))
  if (Object.keys(hostility).length > 0) {
    if (takers('hostility').length === 0) unowned.push({ code: 'not-owned', text: `sides.${Object.keys(hostility)[0]}.hostile: no plugin here fights` })
    takers('hostility').forEach(include)
  }
  for (const id of Object.keys(texts.wording ?? {})) {
    const plugin = here(id, `told.wording.${id}`)
    if (plugin !== undefined && !takers('wording').includes(plugin)) unowned.push({ code: 'not-owned', text: `told.wording.${id}: no plugin here has page words` })
    else include(plugin)
  }
  for (const id of Object.keys(texts.records ?? {})) include(here(id, `told.records.${id}`))
  for (const [event, happening] of Object.entries(scene.events ?? {})) {
    for (const act of happening.do) if ('tell' in act && act.by !== undefined) include(here(act.by, `events.${event}`))
  }
  if (unowned.length > 0) throw sceneFormRefusal(unowned)

  // Each plugin's configuration: the conditions it owns, as they are, and what its share of the scene says.
  const shareOf = (plugin: WorldPlugin): PluginSceneShare => {
    const wording = plugin.scene?.takes?.includes('wording') === true ? texts.wording?.[plugin.descriptor.id] : undefined
    return {
      things: things.filter(x => x.plugin === plugin).map(x => x.thing),
      kept: kept.filter(x => x.plugin === plugin).map(x => x.kind),
      named: named.filter(x => x.plugin === plugin).map(x => x.kind),
      hostility: plugin.scene?.takes?.includes('hostility') === true ? hostility : {},
      ...(wording !== undefined && { wording }),
    }
  }
  // Each plugin's configuration parsed, the issues of every one refused together.
  const pluginConfigs: Raw = {}, issues: z.ZodError['issues'] = []
  for (const plugin of order) {
    const owned = Object.fromEntries(Object.entries(scene.conditions).filter(([word]) => owner.get(word) === plugin))
    const config = { ...owned, ...plugin.scene?.config?.(shareOf(plugin)) }, parsed = plugin.sceneConfigSchema.safeParse(config)
    if (parsed.success) pluginConfigs[plugin.descriptor.id] = parsed.data
    else issues.push(...parsed.error.issues.map(issue => ({ ...issue, path: saidAt(cast, plugin, config, issue.path) })))
  }
  if (issues.length > 0) throw new z.ZodError(issues)
  return { order, pluginConfigs }
}

/** Compiles a stored scene with these plugins, read with their library (formGiven). */
export const compileScene = async (
  stored: StoredScene,
  plugins: ReadonlyArray<WorldPlugin>,
  options: { readonly routing: RoutingAdapter },
): Promise<CompiledScene> => {
  const form = formGiven(plugins), scene = stored.arranged, texts = textsOf(stored)
  refuseFaults(scene, form)
  refuseUnread(scene)
  const cast = sceneCast(scene, form), { things } = cast
  refuseUnfit(cast)
  const { order, pluginConfigs } = sceneConfigs(scene, texts, form, cast)

  // Its roles and sides, as World's scenes hold them. A role that plays things takes on each thing's own role; a name that is
  // both a role and such a thing is refused, for which of the two is played decides what a person sees.
  const roleOf = (id: string): string => {
    const x = things.find(candidate => candidate.thing.id === id), own = x?.plugin.scene?.role?.(x.thing)
    if (own !== undefined && scene.roles?.[id] !== undefined) throw sceneFormRefusal(`roles.${id}: it is a role and a thing a person may play; give one of them another name`)
    return own ?? id
  }
  const parsedAt = <T>(schema: z.ZodType<T>, value: unknown, path: Array<string | number>): T => {
    const parsed = schema.safeParse(value)
    if (!parsed.success) throw new z.ZodError(parsed.error.issues.map(issue => ({ ...issue, path: [...path, ...issue.path] })))
    return parsed.data
  }
  const sides = scene.sides === undefined ? undefined
    : Object.entries(scene.sides).map(([id, { hostile: _, ...side }]) => parsedAt(sceneSideSchema, { id, ...side }, ['sides', id]))
  // Without sides every role sees everything, and World's words then say nothing of it.
  const declaredRoles = Object.entries(scene.roles ?? {}).filter(([, role]) => role.plays === undefined)
    .map(([id, { sees, ...role }]) => parsedAt(sceneRoleSchema, { id, ...role, ...(sees !== undefined && (sides !== undefined || sees !== 'all') ? { sees } : {}) }, ['roles', id]))
  const declared = declaredRoles.length > 0 ? declaredRoles : undefined
  const presetList = Object.entries(scene.roles ?? {}).flatMap(([id, { plays, ...role }]) => plays === undefined ? []
    : [parsedAt(sceneRolePresetSchema, { id, ...role, roles: plays.map(roleOf) }, ['roles', id])])
  const presets = presetList.length > 0 ? presetList : undefined
  assertRolePlugins(declared, order)
  const sceneRoles = sceneRolesFor(declared, sides ?? [], order, pluginConfigs)
  assertPluginConfigs(order, cast, pluginConfigs, sceneRoles?.roles, sides ?? [])
  if (sceneRoles !== undefined) assertDerivedRoles(sceneRoles, presets, sides)

  // Its things made, each after the things it points at and stands in, plugin by plugin in the scene's order.
  const startsAt = scene.conditions.date as IsoTimestamp | undefined
  if (startsAt === undefined) throw sceneFormRefusal('conditions.date: a scene World plays says when it begins')
  const objectMap = new Map<ObjectId, OperationalObject>(), initialObjects: OperationalObject[] = []
  const placed = new Set(things.map(x => x.thing.id)), done = new Set<string>()
  const pending = order.flatMap(plugin => things.filter(x => x.plugin === plugin))
  const waitsFor = ({ thing }: Played) => [...(thing.in === undefined ? [] : [thing.in]), ...refs(thing.set).map(ref => ref.to)].filter(id => placed.has(id) && !done.has(id))
  const context = {
    at: startsAt,
    get objects() { return [...objectMap.values()] },
    objectById: (id: ObjectId) => objectMap.get(id),
    physicalTargetsFor: (id: ObjectId) => {
      const object = objectMap.get(id)
      if (!object) throw new Error(`Unknown physical-layout owner: ${id}`)
      const provider = plugins.find(plugin => plugin.descriptor.id === object.pluginId)?.physicalTargets
      if (!provider) throw new Error(`Plugin ${object.pluginId} does not describe physical targets`)
      return provider(object)
    },
    routing: options.routing,
    pluginConfigs,
    sides: sides ?? [],
  }
  while (pending.length > 0) {
    const ready = pending.findIndex(x => waitsFor(x).length === 0)
    if (ready < 0) refused(pending.map(x => ({ code: 'custom', path: ['parts', x.thing.id], message: `parts.${x.thing.id}: it points at, or stands in, what cannot be made before it: ${waitsFor(x).join(', ')}` })))
    const { plugin, thing, where } = pending.splice(ready, 1)[0]!
    const make = plugin.scene?.make
    if (make === undefined) throw sceneFormRefusal(`${where}: ${plugin.descriptor.id} makes nothing of the things it plays`)
    let made: ReadonlyArray<OperationalObject>
    try { made = (await make(thing, context)).objects }
    catch (error) { throw sceneFormRefusal(`${where}: ${whyOf(error)}`) }
    for (const object of made) {
      if (objectMap.has(object.id)) throw new Error(`scene ${scene.id} has duplicate object id: ${object.id}`)
      objectMap.set(object.id, object)
      initialObjects.push(object)
    }
    done.add(thing.id)
  }
  // Connections describe the initial physical topology. Events may add or remove objects later, but never rewire it.
  const specs = Object.entries(scene.connections ?? {}).map(([id, link]) =>
    parsedAt(electricalConnectionSpecSchema, { id, type: link.by, system: { objectId: link.a.part, portId: link.a.port }, network: { objectId: link.b.part, portId: link.b.port } }, ['connections', id]))
  const connections = compileElectricalConnections(specs, objectMap)
  // What a plugin says against the things together is a fault of the scene, told to whoever makes it, as what it says against one thing is.
  for (const plugin of order) {
    try { plugin.scene?.validateInitialObjects?.(initialObjects, pluginConfigs[plugin.descriptor.id], startsAt, sides ?? [], connections) }
    catch (error) { throw sceneFormRefusal(whyOf(error)) }
  }

  if (scene.opens === undefined) throw sceneFormRefusal('opens: a scene World plays says where its map first looks')
  const cues = sceneCues(scene, texts, cast, new Set([...objectMap.keys()].map(String)))
  const compiled = compiledSceneSchema.parse({
    id: scene.id,
    schemaVersion: 1,
    title: scene.label,
    ...(scene.about === undefined ? {} : { description: scene.about }),
    objectives: texts.objectives ?? [],
    ...(sceneRoles === undefined ? {} : { roles: sceneRoles.roles }),
    ...(presets === undefined ? {} : { rolePresets: presets }),
    ...(sides === undefined ? {} : { sides }),
    plugins: order.map(plugin => plugin.descriptor.id),
    pluginRuntimes: {},
    pluginConfigs,
    connections,
    world: { startsAt },
    initialObjects,
    view: startingView([scene.opens.lon, scene.opens.lat], scene.opens.zoom, order),
    recording: order.flatMap(plugin => { const recording = texts.records?.[plugin.descriptor.id]; return recording === undefined ? [] : [{ pluginId: plugin.descriptor.id, ...recording as Raw }] }),
    ...(cues.length === 0 ? {} : { timeline: { cues } }),
    ...(texts.guide === undefined ? {} : { guide: texts.guide }),
  }) as CompiledScene
  createSceneRuntimeResolver({ plugins }).resolve(compiled)
  return compiled
}
