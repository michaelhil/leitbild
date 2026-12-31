import { geoPointFromLonLat, type CommandResult, type OperationalObject } from '../../../core/model/index.ts'
import type { PluginMapTarget } from '../../../core/plugins/protocol.ts'
import type { Actor } from '../../../core/scenes/actors.ts'
import { routeGroundClick, routeObjectClick, type MapClickContext, type MapClickRoute, type MapTargetPanel } from '../../../ui/map-target-routing.ts'
import { fieldworkPluginId } from '../../../engines/dispatch/laws/ids.ts'
import type { Stop, UnitOrderInput } from '../../../engines/dispatch/laws/order-schema.ts'
import type { Situation, SituationCall, UnitOptions } from '../../../engines/dispatch/laws/situation/schema.ts'
import { fieldworkPluginView } from '../ui-plugin.ts'
import { createFieldworkClient, type CommandOutcome, type FieldworkClient } from '../ui/fieldwork-client.ts'
import {
  cardFor,
  dispatchKindOf,
  jobText,
  overview,
  ownReceipt,
  pinProposal,
  receiptsFromSituation,
  receiptText,
  receiptUndoable,
  saysBesideUndo,
  stopLabelOf,
  toggledChip,
  withReceipts,
  type CardView,
  type OverviewView,
  type PinnedProposal,
  type Receipt,
  type UndoRefusal,
} from '../ui/presenters.ts'
import {
  activationActs,
  answersLastTap,
  initialSelection,
  optionsAnswer,
  reduceSelection,
  selectionChangeEvent,
  stopObjectId,
  type ClickedObject,
  type Decision,
  type Selection,
  type SelectionEffect,
  type SelectionEvent,
  type SelectionState,
} from '../ui/selection.ts'
import { operator, type OpenScene } from './scene-harness.ts'

/**
 * Test-only: a Dispatch panel screen on a real scene, built on the panel's own
 * pure modules: the selection table (`ui/selection.ts`) decides what each
 * click does, the presenters (`ui/presenters.ts`) what the card, lists and
 * receipts show, and the panel's client (`ui/fieldwork-client.ts`) what is
 * read and sent, validated with the Capabilities' own schemas. It performs
 * the selection effects as `DispatchPanel.svelte` does. It reads the
 * situation, and the shown unit's options, after every action and scene step
 * (the panel reads only when a Fieldwork record it sees changed,
 * `fieldworkRecordsKey`, and carries waiting times and ETAs on its own clock
 * between reads; the harness has no clock, so it reads each time); it pins
 * the call card's proposal; and it sends every order through the scene's
 * Capability path as the screen's actor. Map taps are routed as the World
 * surface routes them with the panel open (`ui/map-target-routing.ts`,
 * the plugin's own targeting), so a tap selects, reaches the panel as a map
 * target, clears the shared selection, or does nothing, exactly as in the
 * browser. The selected unit and its current plan determine what target
 * clicks do, and decisions use the same choices as the panel dialog.
 *
 * It counts operator actions: each map tap, ground tap, row tap, card or
 * footer button and dialog option is one, whether or not it acts. The
 * wall clock is the test's own: every action comes `paceMs` after the
 * previous one, as a person's do, unless a test gives its own gap, so the
 * panel's double-click guard (`activationActs`) is exercised exactly.
 * Reads take no wall time, so a refresh comes at the moment of the action
 * before it.
 * Production code never imports this file.
 */

export interface ScreenCall {
  readonly capabilityId: string
  readonly input: unknown
  readonly result: CommandResult
}

/** A button of the selection block's card or of the footer, by what it does. */
export type CardControl =
  | { readonly kind: 'recall' }
  /** The unit card's "Undo last order". */
  | { readonly kind: 'undo' }
  /** The footer's Undo on the latest receipt, this screen's own order. */
  | { readonly kind: 'receipt-undo' }
  | { readonly kind: 'remove-stop'; readonly stopId: string }
  | { readonly kind: 'target-row'; readonly objectId: string }
  /** The call card's Dispatch. */
  | { readonly kind: 'dispatch' }
  | { readonly kind: 'refresh' }
  | { readonly kind: 'chip'; readonly unitId: string }
  | { readonly kind: 'alternative'; readonly unitId: string }
  /** A Deliver-to chip of the call card. */
  | { readonly kind: 'deliver-to'; readonly siteId: string }
  | { readonly kind: 'close' }
  | { readonly kind: 'confirm-close' }
  | { readonly kind: 'site-toggle' }
  | { readonly kind: 'back' }

export interface CardScreen {
  readonly actor: Actor
  /** Operator actions so far. */
  readonly actions: () => number
  readonly resetActions: () => void
  /** Every command this screen sent, with the scene's answer. */
  readonly calls: ReadonlyArray<ScreenCall>
  readonly situation: () => Situation
  readonly selection: () => Selection
  readonly card: () => CardView | null
  readonly lists: () => OverviewView
  readonly receipts: () => ReadonlyArray<Receipt>
  /** The refusal or failure the panel reports outside a target. */
  readonly feedback: () => string | null
  /** The decision the panel shows; null when it has no open dialog. */
  readonly decision: () => Decision | null
  /** The object the map selects. */
  readonly mapSelection: () => string | null
  /** Reads the situation again, and the shown unit's options. */
  readonly sync: () => Promise<void>
  readonly mapTap: (objectId: string, gapMs?: number) => Promise<void>
  readonly groundTap: (position: readonly [number, number], gapMs?: number) => Promise<void>
  /** A tap on a row of the Overview lists. */
  readonly row: (object: ClickedObject, gapMs?: number) => Promise<void>
  readonly press: (control: CardControl, gapMs?: number) => Promise<void>
  readonly decide: (choice: Extract<SelectionEvent, { kind: 'decide' }>['choice'], gapMs?: number) => Promise<void>
  /** Lets wall time pass, as the panel's ticker does. */
  readonly wait: (ms: number) => void
}

/** The gap a person leaves between two actions, comfortably past the double-click interval. */
export const paceMs = 700

const panel: MapTargetPanel = {
  label: 'Dispatch',
  pluginId: fieldworkPluginId,
  // The harness follows the routes itself; the surface only needs to know the panel connected.
  onMapTarget: () => { throw new Error('The card harness follows map routes itself') },
  previewMapTarget: null,
}

const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error)

export const openCardScreen = async (scene: OpenScene, options: { readonly actor?: Actor } = {}): Promise<CardScreen> => {
  const actor = options.actor ?? operator
  const calls: ScreenCall[] = []
  const client: FieldworkClient = createFieldworkClient({
    query: async (capabilityId, input) => await scene.query<unknown>(capabilityId, input, actor),
    invoke: async (capabilityId, input) => {
      const outcome = await scene.scene.invokeCapability(actor, { capabilityId, input })
      if (outcome.kind !== 'command') throw new Error(`${capabilityId} is not a command`)
      calls.push({ capabilityId, input, result: outcome.result })
      return { kind: 'command', result: outcome.result, replayed: false }
    },
  })

  let wallMs = 1_000_000
  let actions = 0
  let situation: Situation | null = null
  let selection: SelectionState = initialSelection
  let unitOptions: UnitOptions | null = null
  let pinned: PinnedProposal | null = null
  let opened: ReadonlySet<string> = new Set()
  let lastSeenCall: SituationCall | null = null
  let receipts: ReadonlyArray<Receipt> = []
  let undoRefusal: UndoRefusal | null = null
  let feedback: string | null = null
  let confirming: string | null = null
  let mapSelection: string | null = null
  let quietFromMs: number | null = null

  const objects = (): ReadonlyArray<OperationalObject> => scene.scene.snapshot().objects
  const kindOf = (objectId: string) => {
    const object = objects().find(entry => entry.id === objectId)
    return object === undefined ? null : dispatchKindOf(object)
  }
  const shown = (): Situation => {
    if (situation === null) throw new Error('The screen has read no situation yet')
    return situation
  }
  const selectedUnit = () => {
    const current = selection.selection
    return current.kind === 'unit' ? shown().units.find(unit => unit.id === current.unitId) : undefined
  }
  const currentDecision = (): Decision | null => selection.selection.kind === 'unit' ? selection.selection.decision ?? null : null
  const currentCard = (): CardView | null => cardFor(shown(), selection.selection, { options: unitOptions, pinned, opened, lastSeenCall, elapsedS: 0, undoRefusal })
  const currentLists = (): OverviewView => overview(shown(), selection.selection, opened, 0)

  const readSituation = async (): Promise<void> => {
    const next = await client.situation()
    receipts = withReceipts(receipts, receiptsFromSituation(situation, next, wallMs))
    situation = next
    const current = selection.selection
    if (current.kind === 'call') lastSeenCall = next.calls.find(call => call.id === current.callId) ?? lastSeenCall
  }

  const readOptions = async (unitId: string): Promise<void> => {
    let answer: UnitOptions
    try {
      answer = await client.unitOptions(unitId)
    } catch (error) {
      feedback = messageOf(error)
      return
    }
    unitOptions = answer
    // As the panel: the options answer the loading notice a tap left while they were on their way.
    if (optionsAnswer(feedback, selectedUnit(), answer)) feedback = null
  }

  const pin = async (callId: string): Promise<void> => {
    pinned = pinned !== null && pinned.callId === callId ? { ...pinned, refreshing: true } : null
    try {
      pinned = pinProposal(situation, callId, await client.recommend(callId))
    } catch (error) {
      if (pinned !== null && pinned.callId === callId) pinned = { ...pinned, refreshing: false }
      feedback = messageOf(error)
    }
  }

  const unitLabel = (unitId: string): string => situation?.units.find(unit => unit.id === unitId)?.label ?? unitId
  const stopLabel = (stop: Stop): string => stopLabelOf(stop, situation, unitOptions, objects())

  const outcomeOf = async (send: () => Promise<CommandOutcome>): Promise<CommandOutcome> => {
    try {
      return await send()
    } catch (error) {
      return { ok: false, code: null, text: messageOf(error) }
    }
  }

  const command = async (run: () => Promise<CommandOutcome>, receipt: { readonly unitIds: ReadonlyArray<string>; readonly target: string; readonly dropped?: string | null; readonly undoable: boolean } | null): Promise<void> => {
    feedback = null
    const outcome = await outcomeOf(run)
    if (!outcome.ok) {
      // As the panel: a refused Undo's text shows once, beside the shown card's disabled Undo, else here.
      feedback = saysBesideUndo(currentCard(), outcome.text) ? null : outcome.text
      return
    }
    if (receipt !== null) receipts = withReceipts(receipts, [ownReceipt({ commandId: outcome.commandId, unitIds: receipt.unitIds, unitLabel: receipt.unitIds.map(unitLabel).join(', '), targetLabel: receipt.target, dropped: receipt.dropped ?? null, undoable: receipt.undoable, atMs: wallMs })])
  }

  const order = async (input: UnitOrderInput): Promise<void> => {
    await command(async () => await client.order(input), { unitIds: input.units, target: input.stops.map(stopLabel).join(' → '), undoable: true })
  }

  /** As the panel: each unit the command named, in turn; the engine's refusal stops there and is kept for that unit card's Undo. */
  const undoEach = async (unitIds: ReadonlyArray<string>, commandId: string): Promise<CommandOutcome> => {
    const [unitId, ...rest] = unitIds
    if (unitId === undefined) throw new Error(`Undo of ${commandId} names no unit`)
    const outcome = await client.undo(unitId, commandId)
    if (!outcome.ok) {
      undoRefusal = { unitId, commandId, text: outcome.text }
      return outcome
    }
    return rest.length === 0 ? outcome : await undoEach(rest, commandId)
  }
  const undo = async (unitIds: ReadonlyArray<string>, commandId: string): Promise<void> => await command(async () => await undoEach(unitIds, commandId), null)

  const perform = async (effect: SelectionEffect): Promise<void> => {
    switch (effect.kind) {
      case 'select':
        feedback = null
        confirming = null
        unitOptions = null
        // The map takes the selection; the panel's selectedObjectId echo of it is no event.
        mapSelection = effect.objectId
        return
      case 'options':
        await readOptions(effect.unitId)
        return
      case 'recommend':
        opened = new Set([...opened, effect.callId])
        await pin(effect.callId)
        return
      case 'submit':
        await command(async () => await client.order(effect.input), {
          unitIds: effect.input.units,
          target: stopLabel(effect.input.stops[0]!),
          dropped: effect.job === null ? null : jobText(effect.job),
          undoable: true,
        })
        return
      case 'remove':
        await command(async () => await client.removeStop(effect.unitId, effect.stopId, effect.expectedPlan), null)
        return
      case 'feedback':
        feedback = effect.text
        return
    }
  }

  async function send(event: SelectionEvent): Promise<void> {
    const before = selection
    const stepped = reduceSelection(selection, event, unitOptions, selectedUnit())
    selection = stepped.state
    // As the panel: a handled tap answers the last one, so the feedback that one left goes.
    if (answersLastTap(event, before, stepped)) feedback = null
    for (const effect of stepped.effects) await perform(effect)
  }

  const sync = async (): Promise<void> => {
    await readSituation()
    const shown = selection.selection
    if (shown.kind === 'unit') await readOptions(shown.unitId)
  }

  /** An operator action at `gapMs` after the previous one. */
  const step = (gapMs: number): void => {
    wallMs += gapMs
    actions += 1
  }

  const mapClickContext = (): MapClickContext => {
    const all = objects()
    const selected = all.find(object => object.id === mapSelection) ?? null
    const context = { objects: all }
    const targeting = fieldworkPluginView.targeting
    return { controller: selected !== null && targeting.isController(selected) ? selected : null, selectedObjectId: selected?.id ?? null, targeting, context, panel, closedMapTargetPanels: [], opensDisplay: () => false }
  }

  /** As the panel: a map target in the double-click interval of a row tap or a command is that double-click's second half. */
  const onMapTarget = async (target: PluginMapTarget): Promise<void> => {
    if (!activationActs(quietFromMs, wallMs)) return
    if (target.kind === 'point') return await send({ kind: 'click', on: { kind: 'ground', point: target.point }, atMs: wallMs })
    const kind = kindOf(target.objectId)
    if (kind === null) return
    await send({ kind: 'click', on: { id: target.objectId, kind }, atMs: wallMs })
  }

  /** What the World surface does with a routed map tap. */
  const follow = async (route: MapClickRoute): Promise<void> => {
    switch (route.kind) {
      case 'select': {
        mapSelection = route.objectId
        const event = selectionChangeEvent(selection, route.objectId, kindOf, wallMs)
        if (event !== null) await send(event)
        return
      }
      case 'panel':
        return await onMapTarget(route.target)
      case 'deselect': {
        // Open ground with a call or a site shown: the surface clears the shared selection, and the panel hears it cleared.
        mapSelection = null
        const event = selectionChangeEvent(selection, null, kindOf, wallMs)
        if (event !== null) await send(event)
        return
      }
      case 'send':
      case 'openPanel':
      case 'display':
        throw new Error(`With the Dispatch panel open, a map tap on a Fieldwork object never routes ${route.kind}`)
      case 'note':
      case 'none':
        return
    }
  }

  /** A card, row or footer command: it acts unless it is the second half of a double-click. */
  const guarded = async (run: () => Promise<void>): Promise<void> => {
    if (!activationActs(quietFromMs, wallMs)) return
    quietFromMs = wallMs
    await run()
  }

  const required = <T>(value: T | null | undefined, what: string): T => {
    if (value === null || value === undefined) throw new Error(`The screen shows no ${what}: ${JSON.stringify(currentCard())}`)
    return value
  }

  const pressed = async (control: CardControl): Promise<void> => {
    const card = currentCard()
    if (control.kind === 'back') return await send({ kind: 'back' })
    if (control.kind === 'receipt-undo') {
      const latest = required(receipts[0], 'receipt')
      if (!receiptUndoable(latest, wallMs)) throw new Error(`The latest receipt offers no Undo: ${receiptText(latest)}`)
      return await undo(latest.unitIds, latest.commandId)
    }
    if (card === null) throw new Error(`No card is open for ${control.kind}`)
    if (card.kind === 'unit') {
      const enabled = (button: { readonly enabled: boolean } | null, what: string): void => {
        if (button === null || !button.enabled) throw new Error(`${what} is not enabled on ${card.title}`)
      }
      switch (control.kind) {
        case 'recall': enabled(card.recall, 'Return'); return await command(async () => await client.recall(card.id), { unitIds: [card.id], target: shown().words.return, undoable: false })
        case 'undo': enabled(card.undo, 'Undo'); return await undo([card.id], required(card.undo.commandId, 'command to undo'))
        case 'remove-stop': {
          required(card.removable ? card.plan.find(stop => stop.id === control.stopId) : null, `removable stop ${control.stopId}`)
          return await send({ kind: 'stop', stopId: control.stopId })
        }
        case 'target-row': {
          const row = required(card.targets.find(entry => stopObjectId(entry.target) === control.objectId), `target row for ${control.objectId}`)
          return await send({ kind: 'target-row', target: row.target })
        }
        default: throw new Error(`A unit card has no ${control.kind}`)
      }
    }
    if (card.kind === 'call') {
      const proposal = card.proposal
      switch (control.kind) {
        case 'dispatch': {
          if (!proposal.button.enabled || proposal.order === null) throw new Error(`Dispatch is not enabled on ${card.label}: ${proposal.button.reason}`)
          return await order(proposal.order)
        }
        case 'refresh': {
          if (!proposal.refresh.enabled) throw new Error(`Refresh is not enabled on ${card.label}`)
          return await pin(card.id)
        }
        case 'chip': {
          pinned = toggledChip(required(pinned, 'pinned proposal'), control.unitId)
          return
        }
        case 'alternative': {
          const unit = required(card.alternatives.flatMap(entry => entry.units).find(entry => entry.unitId === control.unitId), `alternative ${control.unitId}`)
          return await order(unit.order)
        }
        case 'deliver-to': {
          const chip = required(card.deliverTo.filter(entry => entry.enabled).flatMap(entry => entry.sites).find(site => site.siteId === control.siteId), `live Deliver-to chip for ${control.siteId}`)
          return await order(chip.order)
        }
        case 'close':
          if (confirming === card.id) return
          confirming = card.id
          return
        case 'confirm-close':
          if (confirming !== card.id) throw new Error(`Close of ${card.label} asks no confirm`)
          confirming = null
          return await command(async () => await client.closeTask(card.id), null)
        default: throw new Error(`A call card has no ${control.kind}`)
      }
    }
    if (card.kind === 'site' && control.kind === 'site-toggle') {
      const receiving = required(card.receiving, `Accepting toggle on ${card.title}`)
      return await command(async () => await client.setSite(card.id, receiving.toggle.accepting), null)
    }
    throw new Error(`A ${card.kind} card has no ${control.kind}`)
  }

  await sync()
  return {
    actor,
    actions: () => actions,
    resetActions: () => { actions = 0 },
    calls,
    situation: shown,
    selection: () => selection.selection,
    card: currentCard,
    lists: currentLists,
    receipts: () => receipts,
    feedback: () => feedback,
    decision: currentDecision,
    mapSelection: () => mapSelection,
    sync,
    mapTap: async (objectId, gapMs = paceMs) => {
      step(gapMs)
      const object = objects().find(entry => entry.id === objectId)
      if (object === undefined) throw new Error(`The map shows no ${objectId}`)
      await follow(routeObjectClick(object, mapClickContext()))
      await sync()
    },
    groundTap: async (position, gapMs = paceMs) => {
      step(gapMs)
      await follow(routeGroundClick(geoPointFromLonLat(position[0], position[1]), mapClickContext()))
      await sync()
    },
    row: async (object, gapMs = paceMs) => {
      step(gapMs)
      await guarded(async () => await send({ kind: 'click', on: object, atMs: wallMs }))
      await sync()
    },
    press: async (control, gapMs = paceMs) => {
      step(gapMs)
      await guarded(async () => await pressed(control))
      await sync()
    },
    decide: async (choice, gapMs = paceMs) => {
      step(gapMs)
      required(currentDecision(), 'decision dialog')
      await send({ kind: 'decide', choice })
      await sync()
    },
    wait: ms => { wallMs += ms },
  }
}
