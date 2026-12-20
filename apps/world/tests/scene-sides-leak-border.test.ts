// The wire oracle on the halden-border Definition, as T6 acceptance asks:
// a screen holding Red's groups, a screen holding the "Blue (one person)"
// preset and a Controller screen, each driven by the real World client
// modules, play the shipped Definition over a real server, with Red scripted
// for its thirty minutes. Every instance id and label of the copy carries a per-run
// nonce, and each label its own suffix, so no label is another's prefix.
// Blue sends the recommended units as calls appear, its screening and
// overwatch calls included. After every minute the oracle deep-scans what
// each side screen received and built, its Board included, for anything
// outside its side: the other side's objects, labels and command ids. The
// shipped scenes play as shipped; their roles are read from the scene as
// it compiles.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Thing } from '@shared/components'
import type { OperationalObject, SceneRoles } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { fieldworkCommandIds } from '../src/plugins/fieldwork/capabilities.ts'
import { createFieldworkSidedRuntimeAdapter } from '../src/plugins/fieldwork/fixtures/sided-scene.ts'
import { fieldworkPlugin } from '../src/plugins/fieldwork/plugin.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene } from '../src/scenes/definitions.ts'
import { createWireOracle, sideVisibleEventTypes, type Screen } from './fixtures/wire-oracle.ts'
import { waitForCondition } from './helpers.ts'

const borderPlugins = [fieldworkPlugin]

/** A group is configuration in the engine's words: it keeps its id. */
const isGroup = (thing: Thing): boolean => thing.is === 'group'

/**
 * The scene with every placed thing's id suffixed by the nonce, every
 * reference to one rewritten to match, and every placed and event-added
 * thing's label given a suffix of its own, so no label is another's prefix.
 * Groups, types and templates are configuration and keep their ids. This
 * domain wire oracle omits the authored tutorial, whose targets use the
 * original identities.
 */
const withNonce = (source: StoredScene, nonce: string): StoredScene => {
  const { arranged } = source
  const placed = Object.entries(arranged.parts).filter(([, thing]) => !isGroup(thing))
  const ids = new Map<string, string>(placed.map(([id]) => [id, `${id}-${nonce}`]))
  const rewrite = <T>(value: T): T => {
    if (typeof value === 'string') return (ids.get(value) ?? value) as T
    if (Array.isArray(value)) return value.map(rewrite) as T
    if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [ids.get(key) ?? key, rewrite(entry)])) as T
    return value
  }
  const suffix = (label: string, tag: string) => `${label} ${nonce}-${tag}`
  const { guide: _guide, ...told } = source.told
  return {
    arranged: {
      ...arranged,
      parts: {
        ...Object.fromEntries(Object.entries(arranged.parts).filter(([, thing]) => isGroup(thing))),
        ...Object.fromEntries(placed.map(([id, thing], index) => [ids.get(id)!, { ...thing, label: suffix(thing.label ?? id, `i${String(index).padStart(2, '0')}`) }])),
      },
      events: Object.fromEntries(Object.entries(arranged.events ?? {}).map(([eventId, happening], eventIndex) => [eventId, {
        ...happening,
        do: happening.do.map(act => {
          const rewritten = rewrite(act)
          if (!('add' in rewritten)) return rewritten
          const added = Object.entries(rewritten.add).map(([id, thing]) => [id, thing.label === undefined ? thing : { ...thing, label: suffix(thing.label, `c${String(eventIndex).padStart(2, '0')}`) }])
          return { ...rewritten, add: Object.fromEntries(added) }
        }),
      }])),
    },
    told,
  }
}

/**
 * One oracle run: a shipped scene, as shipped (its unit types name library types; each beginning publishes them), how
 * many minutes it plays, and whether Red's screen gives orders.
 */
const oracleScene = async (source: StoredScene, minutes: number, redOrders: boolean) => {
  const nonce = crypto.randomUUID().slice(0, 8)
  const scene = withNonce(source, nonce)
  /** The scene's roles: the declared Controller and the role each group derives, as compile merges them. */
  const compiled = await compileScene(scene, borderPlugins, { routing: createDirectRoutingAdapter() })
  const roles = compiled.roles ?? []
  const declaration: SceneRoles = { roles, presets: compiled.rolePresets ?? [], sides: compiled.sides ?? [] }
  const [blueSide, redSide] = (compiled.sides ?? []).map(side => side.id) as [string, string]
  const sideRoles = (side: string) => roles.filter(role => role.class === 'operator' && role.sees !== 'all' && role.sees?.includes(side) === true).map(role => role.id)
  const controllerRole = roles.find(role => role.class === 'controller')!.id
  const originalId = (id: string) => `${id}-${nonce}`
  const item = (id: string) => {
    const thing = scene.arranged.parts[originalId(id)]!
    if (thing.at === undefined || !('lon' in thing.at)) throw new Error(`${id} stands nowhere on the map`)
    return { id: originalId(id), label: thing.label!, position: [thing.at.lon, thing.at.lat] as const }
  }

  const oracle = createWireOracle(declaration)
  const { registry, createScreen, join, fieldworkIds, fieldworkType, sideCommands, takeInventory, forbiddenFor, expectNoLeak, barrier, eventsReceived, command, recommendAs, surfaceText, screens } = oracle

  let red: Screen
  let blue: Screen
  let controller: Screen

  /** What each side screen received before this step: the oracle scans what came since, and every store. */
  const marks = (): Map<Screen, { readonly http: number; readonly ws: number }> => new Map([red, blue].map(screen => [screen, { http: screen.http.length, ws: screen.ws.length }]))

  /** A side sends the recommended units to each of its unserved tasks that free units can cover, as a tap on the call and one on Dispatch would. */
  const dispatchAs = async (screen: Screen): Promise<number> => {
    let sent = 0
    for (const object of screen.stores?.objects ?? []) {
      if (fieldworkType(object) !== 'task' || object.operational.status !== 'open') continue
      const recommendation = await recommendAs(screen, object.id)
      const proposal = recommendation.proposal
      if (proposal === null || proposal.covers.covered < proposal.covers.needed) continue
      const outcome = await command(screen, fieldworkCommandIds.order, proposal.order)
      if (outcome.kind === 'command' && outcome.result.ok) sent++
    }
    return sent
  }

  /** Red's commander sends its recommendations for its calls, then moves a free shooter of its own to a point beside KNUT. */
  const redOpens = async (): Promise<number> => {
    const sent = await dispatchAs(red)
    await barrier(red, blue, controller)
    const busy = new Set((red.stores?.objects ?? []).flatMap(object => {
      const data = object.pluginData as { readonly type?: string; readonly taskId?: string }
      return fieldworkType(object) === 'unit' && data.taskId !== undefined ? [object.id] : []
    }))
    const shooter = (red.stores?.objects ?? []).find(object => fieldworkType(object) === 'unit' && !busy.has(object.id) && object.id.startsWith('red-tank'))
    expect(shooter).toBeDefined()
    const knut = item('knut').position
    const moved = await command(red, fieldworkCommandIds.order, { units: [shooter!.id], stops: [{ point: { type: 'Point', coordinates: [knut[0] + 0.01, knut[1] + 0.01] } }] })
    expect(moved).toMatchObject({ kind: 'command', result: { ok: true } })
    return sent + 1
  }

  describe(`the wire oracle on ${source.arranged.id}`, () => {
    beforeAll(async () => {
      await oracle.open({ plugins: borderPlugins, scenes: [scene], runtimeAdapters: [createFieldworkSidedRuntimeAdapter()], preparedId: scene.arranged.id })
    })

    afterAll(async () => { await oracle.close() })

    test('the copy carries the nonce on every item, and no label is another\'s prefix', () => {
      const items = Object.entries(scene.arranged.parts).filter(([, thing]) => !isGroup(thing)).map(([id, thing]) => ({ id, label: thing.label ?? '' }))
      expect(items.every(entry => entry.id.endsWith(`-${nonce}`) && entry.label.includes(nonce))).toBe(true)
      const labels = items.map(entry => entry.label)
      expect(labels.filter(label => labels.some(other => other !== label && other.startsWith(label)))).toEqual([])
      // Every reference the events make to a thing, as a value or as the thing an alteration names, names the copy's id.
      const named = new Set(Object.entries(source.arranged.parts).filter(([, thing]) => !isGroup(thing)).map(([id]) => id)), references: string[] = []
      const collect = (value: unknown): void => {
        if (typeof value === 'string' && (named.has(value) || named.has(value.replace(`-${nonce}`, '')))) references.push(value)
        else if (Array.isArray(value)) value.forEach(collect)
        else if (value !== null && typeof value === 'object') Object.entries(value).forEach(([key, entry]) => { collect(key); collect(entry) })
      }
      collect(scene.arranged.events)
      expect(references.length).toBeGreaterThan(0)
      expect(references.filter(reference => !reference.endsWith(`-${nonce}`))).toEqual([])
    })

    test(`Red's groups, the one-person Blue preset and the Controller play ${minutes} minutes, and nothing reaches a side screen outside its side, its Board included`, async () => {
      red = createScreen('red', sideRoles(redSide))
      blue = createScreen('blue', compiled.rolePresets![0]!.roles)
      controller = createScreen('controller', [controllerRole])
      expect(blue.roleIds).toEqual(sideRoles(blueSide))
      if (redOrders) expect(compiled.rolePresets!.some(preset => [...preset.roles].sort().join() === [...red.roleIds].sort().join())).toBe(true)
      for (const screen of [red, blue, controller]) await join(screen)
      expect(fieldworkIds(controller).length).toBeGreaterThan(fieldworkIds(blue).length)
      // The oracle watches each side's units and tasks by id and by label, and a public site by neither.
      await takeInventory()
      expect(forbiddenFor(blueSide)).toEqual(expect.arrayContaining([item('red-tank-2').id, item('red-tank-2').label]))
      expect(forbiddenFor(redSide)).toEqual(expect.arrayContaining([item('blue-tank-2').id, item('blue-tank-2').label, item('blue-op-1').id, item('blue-screen').id, item('blue-screen').label]))
      if (redOrders) expect(forbiddenFor(blueSide)).toEqual(expect.arrayContaining([item('red-attack').id, item('red-attack').label, item('red-scout').id, item('red-scout').label]))
      expect(forbiddenFor(blueSide)).not.toContain(item('ystehede').id)
      expect(forbiddenFor(redSide)).not.toContain(item('knut').id)
      await expectNoLeak(red, redSide)
      await expectNoLeak(blue, blueSide)

      const reg = await registry()
      let sent = 0
      let redSent = 0
      for (let minute = 1; minute <= minutes; minute++) {
        const since = marks()
        if (minute === 1) {
          sent += await dispatchAs(blue)
          if (redOrders) redSent += await redOpens()
        }
        await reg.advanceExecution(oracle.runId(), { minutes: 1 })
        await waitForCondition('maximum pace finished', () => reg.leaseSummary(oracle.runId()).leasesByKind['maximum-pace'] === 0)
        await barrier(red, blue, controller)
        sent += await dispatchAs(blue)
        if (redOrders) redSent += await dispatchAs(red)
        await barrier(red, blue, controller)
        const built = minute % 5 === 0 ? { red: [await surfaceText(red)], blue: [await surfaceText(blue)] } : { red: [], blue: [] }
        await expectNoLeak(red, redSide, since.get(red), built.red)
        await expectNoLeak(blue, blueSide, since.get(blue), built.blue)
      }
      expect(sent).toBeGreaterThan(redOrders ? 5 : 10)
      const commandsSeeing = (side: string) => [...sideCommands.entries()].filter(([, sees]) => sees.includes(side)).map(([commandId]) => commandId)
      expect(commandsSeeing(blueSide).length).toBeGreaterThanOrEqual(sent)
      if (redOrders) {
        // Red's commands are watched for on Blue's screen, and Blue's on Red's: the scans above found none of them.
        expect(redSent).toBeGreaterThanOrEqual(3)
        expect(commandsSeeing(redSide).length).toBeGreaterThanOrEqual(redSent)
        expect(forbiddenFor(blueSide)).toEqual(expect.arrayContaining(commandsSeeing(redSide)))
        expect(forbiddenFor(redSide)).toEqual(expect.arrayContaining(commandsSeeing(blueSide)))
      } else {
        // Red's scripted moves come from the timeline, not from a side.
        expect(commandsSeeing(redSide)).toEqual([])
      }
    }, 300_000)

    test('every track a side holds or received is whitelisted, side sockets get only side-visible events, and Blue\'s step-loss tasks reach Blue alone', async () => {
      const lossTasks = (screen: Screen) => fieldworkIds(screen).filter(id => id.includes(':loss-'))
      if (!redOrders) expect(lossTasks(blue).length).toBeGreaterThan(0)
      expect(lossTasks(controller)).toEqual(expect.arrayContaining(lossTasks(blue)))
      expect(lossTasks(red)).toEqual([])
      for (const [screen, side] of [[blue, blueSide], [red, redSide]] as const) {
        const tracks = [
          ...eventsReceived(screen).flatMap(event => event.type === 'object.upserted' && event.object !== undefined ? [event.object as OperationalObject] : []),
          ...(screen.stores?.objects ?? []),
        ].filter(object => fieldworkType(object) === 'track')
        expect(tracks.length).toBeGreaterThan(0)
        for (const track of tracks) {
          expect({ id: track.id, audience: track.audience, provenance: track.provenance, alerts: track.alerts }).toEqual({ id: track.id, audience: [side], provenance: { source: 'simulator' }, alerts: [] })
          expect([track.id, Object.keys(track.pluginData as object).filter(key => !['type', 'tier', 'fix', 'identity'].includes(key))]).toEqual([track.id, []])
          expect([track.id, ['tasking', 'telemetry', 'context'].filter(key => key in track)]).toEqual([track.id, []])
        }
        expect((screen.stores?.objects ?? []).filter(object => fieldworkType(object) === 'track-index')).toEqual([])
        expect(screen.realtime).toEqual([])
        expect([...new Set(eventsReceived(screen).map(event => event.type))].filter(type => !sideVisibleEventTypes.has(type))).toEqual([])
      }
      await expectNoLeak(red, redSide)
      await expectNoLeak(blue, blueSide)
    })

    test('the Controller switches to the one-person Blue preset in place and keeps no Red truth id', async () => {
      const epoch = controller.epoch
      const http = controller.http.length
      controller.connection.setRoles(oracle.runId(), blue.roleIds)
      await waitForCondition('the Controller screen adopts its Blue perspective', () => controller.epoch > epoch)
      const readyIndex = controller.ws.findIndex(entry => entry.type === 'realtime.ready' && entry.epoch === controller.epoch)
      expect(readyIndex).toBeGreaterThan(0)
      await barrier(controller, blue)
      expect(fieldworkIds(controller)).toEqual(fieldworkIds(blue))
      await expectNoLeak(controller, blueSide, { http, ws: readyIndex })
      for (const screen of screens) expect({ screen: screen.name, errors: screen.errors }).toEqual({ screen: screen.name, errors: [] })
    })
  })
}

await oracleScene(builtinScene('halden-border'), 30, false)
