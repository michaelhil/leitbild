<script lang="ts">
  import { untrack } from 'svelte'
  import { geoPointFromLonLat, objectIdSchema, type ObjectId } from '../../../core/model/index.ts'
  import type { PluginMapTarget } from '../../../core/plugins/protocol.ts'
  import { loadMapSymbols } from '../../../ui/map-runtime/map-symbols.ts'
  import type { SurfacePanelProps } from '../../../core/plugins/surface-panel.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { neutralLexicon } from '../../../engines/dispatch/laws/lexicon.ts'
  import type { Stop, UnitOrderInput } from '../../../engines/dispatch/laws/order-schema.ts'
  import type { Situation, SituationCall, UnitOptions } from '../../../engines/dispatch/laws/situation/schema.ts'
  import { dispatchMapCover, panelBottomClearancePx, panelEdgeGapPx, panelLayoutFor, panelTopClearancePx, rideLayoutFor, sheetOpen, shownClearOfPanel } from './dispatch-layout.ts'
  import { dispatchWords, markRideWords } from './dispatch-words.ts'
  import { createIconCache, runFieldworkClient, situationIconIds, type CommandOutcome } from './fieldwork-client.ts'
  import {
    cardFor,
    contactRows,
    dispatchKindOf,
    edgeTabText,
    fieldworkRecordsKey,
    emptySelectionText,
    jobText,
    overview,
    ownReceipt,
    pinProposal,
    receiptsFromSituation,
    receiptText,
    receiptUndoable,
    saysBesideUndo,
    stopLabelOf,
    targetingFor,
    toggledChip,
    withReceipts,
    type PinnedProposal,
    type Receipt,
    type UndoRefusal,
  } from './presenters.ts'
  import {
    activationActs,
    answersLastTap,
    initialSelection,
    optionsAnswer,
    reduceSelection,
    secondHalf,
    selectedObjectOf,
    selectionChangeEvent,
    type ClickedObject,
    type DispatchObjectKind,
    type SelectionEffect,
    type SelectionEvent,
    type Tap,
    type SelectionState,
  } from './selection.ts'
  import DispatchDecision from './DispatchDecision.svelte'
  import ContactsSection from './ContactsSection.svelte'
  import OverviewLists from './OverviewLists.svelte'
  import RideAlong from './RideAlong.svelte'
  import RideCar from './RideCar.svelte'
  import RideFrame from './RideFrame.svelte'
  import { isPerson, markOf, type HandPlace, type RideLink } from './ride-along.ts'
  import SelectionCard from './SelectionCard.svelte'

  // Map clicks, the unit grid, and keyboard-accessible target rows share the same selection rules.
  const props: SurfacePanelProps = $props()

  const client = $derived(runFieldworkClient(props.sceneId))
  let situation = $state.raw<Situation | null>(null)
  /** The scene time of the situation's read, in ms; its clocks run on from there. */
  let readAtRunMs = $state<number | null>(null)
  let clock = $state(0)
  let problem = $state<string | null>(null)
  let selection = $state.raw<SelectionState>(initialSelection)
  let options = $state.raw<UnitOptions | null>(null)
  let unitPending = $state(false)
  let pinned = $state.raw<PinnedProposal | null>(null)
  let opened = $state.raw<ReadonlySet<string>>(new Set())
  let lastSeenCall = $state.raw<SituationCall | null>(null)
  let receipts = $state.raw<ReadonlyArray<Receipt>>([])
  let undoRefusal = $state.raw<UndoRefusal | null>(null)
  /** The last refusal or failure the panel reports outside a target, shown in the card's slot. */
  let feedback = $state<string | null>(null)
  /** Counts what the panel said there, so the same words said again are drawn, and announced, as a new line. */
  let feedbackKey = $state(0)
  const say = (text: string | null): void => {
    feedback = text
    if (text !== null) feedbackKey += 1
  }
  /** The call whose Close waits for its inline confirm. */
  let confirming = $state<string | null>(null)
  let surfaceWidth = $state(0)
  let surfaceHeight = $state(0)
  let panelSize = $state.raw({ width: 0, height: 0 })
  let sheetOpenedByOperator = $state(false)
  let iconRevision = $state(0)
  let root = $state<HTMLElement | null>(null)
  /** The card and the lists, which scroll as one. */
  let body = $state<HTMLElement | null>(null)
  let disposed = false
  /** When the last command acted: the double-click guard. */
  let quietFromMs: number | null = null

  const icons = createIconCache({ load: loadMapSymbols, changed: () => { iconRevision += 1 } })
  const icon = (id: string): string | undefined => {
    void iconRevision
    return icons.svg(id)
  }
  const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error)

  const selectedUnit = $derived.by(() => {
    const selected = selection.selection
    return selected.kind === 'unit' ? situation?.units.find(unit => unit.id === selected.unitId) : undefined
  })
  const decision = $derived(selection.selection.kind === 'unit' ? selection.selection.decision : undefined)
  const layout = $derived(panelLayoutFor(surfaceWidth, surfaceHeight, selection.selection.kind === 'unit'))
  const open = $derived(layout.mode === 'docked' || sheetOpen(sheetOpenedByOperator, selectedObjectOf(selection.selection) !== null))
  /** Whether the scene's time stands still, as the panel's own clock sees it: whoever drives by hand waits meanwhile. */
  let still = $state(false)
  let tickedAt: string | undefined
  /** The car of the background traffic that is ridden along with: the surface chose it by a click on the map. A unit's ride takes its place. */
  const riddenCarId = $derived(props.selectedItemId?.startsWith('mark:') ? props.selectedItemId.slice('mark:'.length) : null)
  const leaveCar = (): void => { if (riddenCarId !== null) props.onSelectItem(null) }
  $effect(() => {
    if (riddenCarId !== null) untrack(() => {
      ridingId = null
      rideShown = null
      rideAsked = null
    })
  })
  /** The unit whose seat is shown beside the map. */
  let ridingId = $state<string | null>(null)
  const ridden = $derived(ridingId === null ? undefined : props.objects.find(object => object.id === ridingId))
  const riddenRow = $derived(ridingId === null ? undefined : situation?.units.find(unit => unit.id === ridingId))
  const panelCover = $derived(dispatchMapCover(layout, panelSize, open))
  const rideLayout = $derived(ridden === undefined && riddenCarId === null ? null : rideLayoutFor({ width: surfaceWidth, height: surfaceHeight }, panelCover))
  /** Whose ride the frame beside the map shows; null while there is none. */
  const rideLabel = $derived.by(() => {
    if (ridden !== undefined) return riddenRow === undefined ? null : `${dispatchWords.rideAlong}: ${ridden.label}`
    if (riddenCarId === null || props.movingMarks === null) return null
    const words = markRideWords(isPerson(riddenCarId))
    return `${words.along}: ${props.movingMarks.labels[riddenCarId] ?? words.name}`
  })
  /** What the panel and the ride hide of the map. */
  const mapCover = $derived(rideLayout?.cover ?? panelCover)
  const elapsedS = $derived.by(() => {
    void clock
    const now = props.currentTime()
    return readAtRunMs === null || now === undefined ? 0 : Math.max(0, (Date.parse(now) - readAtRunMs) / 1_000)
  })
  const card = $derived(situation === null ? null : cardFor(situation, selection.selection, { options, pinned, opened, lastSeenCall, elapsedS, undoRefusal }))
  const lists = $derived(situation === null ? null : overview(situation, selection.selection, opened, elapsedS))
  const contacts = $derived.by(() => {
    if (lists === null || !lists.contacts) return []
    void clock
    const now = props.currentTime()
    return contactRows(props.objects, now === undefined ? null : Date.parse(now), selectedObjectOf(selection.selection))
  })
  /** Wall time, on the panel's clock, for the receipts' Undo window. */
  const nowMs = $derived.by(() => {
    void clock
    return Date.now()
  })
  const missingArtwork = $derived.by(() => {
    void iconRevision
    return icons.missing()
  })

  const kindOfObject = (objectId: string): DispatchObjectKind | null => {
    const object = props.objects.find(entry => entry.id === objectId)
    return object === undefined ? null : dispatchKindOf(object)
  }

  /** A command from the card, a row or the footer: it acts unless it is the second half of a double-click. */
  const act = <Args extends ReadonlyArray<unknown>>(run: (...args: Args) => void) => (...args: Args): void => {
    const now = Date.now()
    if (!activationActs(quietFromMs, now)) return
    quietFromMs = now
    run(...args)
  }

  /** The last click anywhere, and the one before it. */
  let taps: { readonly before: Tap | null; readonly last: Tap | null } = { before: null, last: null }
  const tapped = (event: MouseEvent): void => { taps = { before: taps.last, last: { x: event.clientX, y: event.clientY, atMs: Date.now() } } }
  /** Ride along gives no order, so it acts as soon as the card stands: only the second half of a double-click, which lands where the first did, does nothing. */
  const rideTapped = (unitId: string): void => {
    if (taps.last !== null && secondHalf(taps.before, taps.last)) return
    quietFromMs = Date.now()
    ride(unitId)
  }

  // ——— Reads ———

  let situationRead = 0
  const readSituation = async (): Promise<void> => {
    const read = ++situationRead
    try {
      const next = await client.situation()
      if (disposed || read !== situationRead) return
      const now = props.currentTime()
      readAtRunMs = now === undefined ? null : Date.parse(now)
      receipts = withReceipts(receipts, receiptsFromSituation(situation, next, Date.now()))
      situation = next
      problem = null
      const wanted = pinWanted, shown = selection.selection
      pinWanted = null
      if (wanted !== null && next.features.scriptedAdvice !== true && shown.kind === 'call' && shown.callId === wanted) void pin(wanted)
      icons.request([...situationIconIds(next), ...contactRows(props.objects, null, null).map(row => row.icon)])
    } catch (error) {
      if (!disposed && read === situationRead) problem = `${dispatchWords.readFailed}: ${messageOf(error)}`
    }
  }

  let optionsRead = 0
  const readOptions = async (unitId: string): Promise<void> => {
    const read = ++optionsRead
    try {
      const answer = await client.unitOptions(unitId)
      const selected = selection.selection
      if (!disposed && read === optionsRead && selected.kind === 'unit' && selected.unitId === unitId) {
        options = answer
        if (optionsAnswer(feedback, selectedUnit, answer)) say(null)
      }
    } catch (error) {
      if (!disposed && read === optionsRead) say(messageOf(error))
    }
  }

  /** A call opened before the first situation was read: whether the desk suggests is known only then. */
  let pinWanted: string | null = null
  let pinRead = 0
  /** Pins the call's proposal; asked again (Refresh), the old answer stays, greyed, until the new one arrives. */
  const pin = async (callId: string): Promise<void> => {
    const read = ++pinRead
    pinned = pinned !== null && pinned.callId === callId ? { ...pinned, refreshing: true } : null
    try {
      const answer = await client.recommend(callId)
      if (!disposed && read === pinRead) pinned = pinProposal(situation, callId, answer)
    } catch (error) {
      if (!disposed && read === pinRead) {
        if (pinned !== null && pinned.callId === callId) pinned = { ...pinned, refreshing: false }
        say(messageOf(error))
      }
    }
  }

  // ——— The selection table ———

  const send = (event: SelectionEvent): void => {
    if (unitPending && (event.kind === 'target-row' || event.kind === 'stop' || event.kind === 'decide' ||
      (event.kind === 'click' && event.on.kind !== 'unit' && selectedUnit !== undefined))) return
    const before = selection
    const stepped = reduceSelection(selection, event, options, selectedUnit)
    selection = stepped.state
    if (answersLastTap(event, before, stepped)) say(null)
    for (const effect of stepped.effects) perform(effect)
  }

  const perform = (effect: SelectionEffect): void => {
    switch (effect.kind) {
      case 'select':
        say(null)
        confirming = null
        options = null
        props.onSelectObject(effect.objectId === null ? null : objectIdSchema.parse(effect.objectId))
        return
      case 'options':
        void readOptions(effect.unitId)
        return
      case 'recommend':
        opened = new Set([...opened, effect.callId])
        // Where the scene scripts advice, the desk asks for no suggestion of its own.
        if (situation === null) pinWanted = effect.callId
        else if (situation.features.scriptedAdvice !== true) void pin(effect.callId)
        return
      case 'submit': {
        const unitId = effect.input.units[0]!
        void editUnit(unitId, async () => await client.order(effect.input), {
          unitIds: [unitId], target: stopLabel(effect.input.stops[0]!), dropped: effect.job === null ? null : jobText(effect.job), undoable: true,
        }, effect.input.when === undefined)
        return
      }
      case 'remove':
        void editUnit(effect.unitId, async () => await client.removeStop(effect.unitId, effect.stopId, effect.expectedPlan))
        return
      case 'feedback':
        say(effect.text)
        return
    }
  }

  const unitLabel = (unitId: string): string => situation?.units.find(unit => unit.id === unitId)?.label ?? unitId
  const stopLabel = (stop: Stop): string => stopLabelOf(stop, situation, options, props.objects)

  const outcomeOf = async (run: () => Promise<CommandOutcome>): Promise<CommandOutcome> => {
    try {
      return await run()
    } catch (error) {
      return { ok: false, code: null, text: messageOf(error) }
    }
  }

  /**
   * A card's command: a refusal shows in the card's slot, unless the shown card already says it beside its disabled Undo;
   * an accepted order leaves a receipt, with Undo when the engine can take the order back.
   */
  const command = async (run: () => Promise<CommandOutcome>, receipt: { readonly unitIds: ReadonlyArray<string>; readonly target: string; readonly dropped?: string | null; readonly undoable: boolean } | null): Promise<boolean> => {
    say(null)
    const outcome = await outcomeOf(run)
    if (disposed) return false
    if (!outcome.ok) {
      say(open && saysBesideUndo(card, outcome.text) ? null : outcome.text)
      return false
    }
    if (receipt !== null) {
      receipts = withReceipts(receipts, [ownReceipt({ commandId: outcome.commandId, unitIds: receipt.unitIds, unitLabel: receipt.unitIds.map(unitLabel).join(', '), targetLabel: receipt.target, dropped: receipt.dropped ?? null, undoable: receipt.undoable, atMs: Date.now() })])
    }
    return true
  }

  const order = (input: UnitOrderInput): void => {
    void command(async () => await client.order(input), { unitIds: input.units, target: input.stops.map(stopLabel).join(' → '), undoable: true })
  }

  /** Sends the units the call's incident type proposes: the desk picks them, and the order is given as any other; where some are not free, it says which. */
  const sendProposed = async (callId: string): Promise<void> => {
    say(null)
    try {
      const answer = await client.package(callId)
      if (disposed) return
      if (answer.order === null) say(answer.refusal)
      else order(answer.order)
    } catch (error) {
      if (!disposed) say(messageOf(error))
    }
  }

  /** Takes back a command's order of each unit it named, in turn; the engine's refusal stops there and leaves that unit card's Undo disabled with it. */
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
  const undo = (unitIds: ReadonlyArray<string>, commandId: string): void => {
    void editUnit(unitIds[0]!, async () => {
      const outcome = await outcomeOf(async () => await undoEach(unitIds, commandId))
      // An Undo from the folded sheet's tab that is refused opens the sheet, where its reason can be read.
      if (!outcome.ok && !open) sheetOpenedByOperator = true
      return outcome
    })
  }

  const editUnit = async (unitId: string, run: () => Promise<CommandOutcome>, receipt: Parameters<typeof command>[1] = null, initialOrder = false): Promise<void> => {
    if (unitPending) return
    const startedFrom = selection.selection
    unitPending = true
    try {
      const accepted = await command(run, receipt)
      if (!disposed) {
        if (accepted && initialOrder && selection.selection === startedFrom) send({ kind: 'initial-order-accepted', unitId })
        await readSituation()
        const shown = selection.selection
        if (shown.kind === 'unit' && shown.unitId === unitId) await readOptions(unitId)
      }
    } finally { unitPending = false }
  }

  const decisionTitle = $derived(decision === undefined ? '' : decision.kind === 'remove'
    ? 'Remove stop?'
    : decision.assigned ? 'Change the plan?' : decision.planned !== undefined ? dispatchWords.alreadyPlanned : 'Move here?')
  const decisionText = $derived(decision === undefined ? '' : decision.kind === 'remove'
    ? `${selectedUnit?.label ?? 'Unit'}: Stop ${decision.stop.index} · ${decision.stop.label}`
    : `${decision.planned === undefined ? '' : `${decision.planned}. `}${selectedUnit?.label ?? 'Unit'} → ${stopLabel(decision.target)}${decision.currentLabel === null ? '' : ` · Current: ${decision.currentLabel}`}`)
  const decisionActions = $derived.by(() => {
    if (!decision) return []
    if (decision.kind === 'remove') return [{ label: 'Remove stop', danger: true, run: () => send({ kind: 'decide', choice: 'remove' }) }]
    const replace = {
      label: decision.assigned ? 'Replace current target' : decision.planned !== undefined ? dispatchWords.sendAnyway : 'Move here',
      run: () => send({ kind: 'decide', choice: 'replace' }),
      disabled: !decision.replace,
      ...(!decision.replace ? { reason: decision.replaceReason ?? 'The current stop cannot be replaced.' } : {}),
    }
    return decision.assigned ? [replace, {
      label: 'Add to plan', run: () => send({ kind: 'decide', choice: 'add' }),
      disabled: !decision.add,
      ...(!decision.add ? { reason: decision.addReason ?? 'This stop cannot be added to the plan.' } : {}),
    }] : [replace]
  })

  const toggleChip = (unitId: string): void => {
    if (pinned !== null) pinned = toggledChip(pinned, unitId)
  }

  /** A row tap: that object's card, and a pan only when the map shows it under the panel or not at all. */
  const openRow = (object: ClickedObject): void => {
    send({ kind: 'click', on: object, atMs: Date.now() })
    if (object.kind !== 'unit' && selectedUnit !== undefined) return
    const view = props.mapView
    const point = props.objects.find(entry => entry.id === object.id)?.spatial.position?.point
    if (view === null || point === undefined || surfaceWidth <= 0 || surfaceHeight <= 0) return
    if (shownClearOfPanel(view, { width: surfaceWidth, height: surfaceHeight }, mapCover, point.coordinates)) return
    props.onFocusMap({ kind: 'point', center: [point.coordinates[0], point.coordinates[1]] })
  }

  /** The zoom at which the map tells one street from the next. */
  const streetZoom = 15
  const ride = (unitId: string): void => {
    leaveCar()
    ridingId = ridingId === unitId ? null : unitId
    rideShown = null
    rideAsked = null
  }
  /** Whether the map showed the ridden unit last time; null until the map was brought to it. */
  let rideShown: boolean | null = null

  /**
   * A map click while one of the plugin's units is selected: the surface hands every one to the panel and never sends.
   * One within the double-click interval of a row tap or a command is that double-click's second half: the lists
   * folded under the pointer, so it lands on the map, and it does nothing.
   */
  const onMapTarget = (selectedId: ObjectId, target: PluginMapTarget): void => {
    const shown = selection.selection
    if (shown.kind !== 'unit' || shown.unitId !== selectedId) return
    if (!activationActs(quietFromMs, Date.now())) return
    if (target.kind === 'point') {
      send({ kind: 'click', on: { kind: 'ground', point: target.point }, atMs: Date.now() })
      return
    }
    const kind = kindOfObject(target.objectId)
    // Another plugin's object is nothing the panel orders to.
    if (kind === null) return
    send({ kind: 'click', on: { id: target.objectId, kind }, atMs: Date.now() })
  }

  const fold = (): void => {
    sheetOpenedByOperator = false
    send({ kind: 'back' })
  }

  let rideView: SurfacePanelProps['mapView'] = null
  let rideAsked: SurfacePanelProps['mapView'] = null
  const followRide = (view: NonNullable<SurfacePanelProps['mapView']>, center: readonly [number, number], shown: boolean): void => {
    // A camera still on its way reports its old view: nothing is asked of it until it has arrived.
    if (rideAsked === view) return
    const moved = rideView !== view
    rideView = view
    if (rideShown === null) {
      rideShown = true
      rideAsked = view
      // A frame later: the ride's own cover shifts the camera first, which would end this flight as it begins.
      requestAnimationFrame(() => {
        rideAsked = props.mapView
        if (ridingId !== null || riddenCarId !== null) props.onFocusMap({ kind: 'view', center, zoom: Math.max(streetZoom, view.zoom), bearing: view.bearing })
      })
    } else if (shown || moved) rideShown = shown
    else if (rideShown) {
      rideAsked = view
      props.onFocusMap({ kind: 'point', center })
    }
  }

  const editable = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

  runOnMount(() => {
    const element = root
    const surface = element?.parentElement
    if (!element || !surface) throw new Error('The Dispatch panel was not mounted inside the World surface')
    const surfaceObserver = new ResizeObserver(() => {
      surfaceWidth = surface.clientWidth
      surfaceHeight = surface.clientHeight
    })
    surfaceObserver.observe(surface)
    const panelObserver = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect()
      panelSize = { width: rect.width, height: rect.height }
    })
    panelObserver.observe(element)
    const ticker = window.setInterval(() => {
      clock += 1
      const now = props.currentTime()
      still = now !== undefined && now === tickedAt
      tickedAt = now
    }, 1_000)
    // Esc is a desktop accelerator for the banner's and the card's ×; it never takes a key typed into a field.
    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || decision !== undefined || !props.keysActive || editable(event.target)) return
      if (selectedObjectOf(selection.selection) === null) return
      event.preventDefault()
      send({ kind: 'back' })
    }
    window.addEventListener('keydown', onKeydown)
    const release = props.connectInteraction({ onMapTarget })
    return () => {
      disposed = true
      window.clearInterval(ticker)
      window.removeEventListener('keydown', onKeydown)
      surfaceObserver.disconnect()
      panelObserver.disconnect()
      release()
      props.onMapTargeting(null)
      props.onWatchMarks(null)
    }
  })

  // Every change of a Fieldwork record the screen sees reads the situation again, and the shown unit's options; the first runs on open.
  const recordsKey = $derived(fieldworkRecordsKey(props.objects))
  $effect(() => {
    void recordsKey
    untrack(() => {
      void readSituation()
      const shown = selection.selection
      if (shown.kind === 'unit') void readOptions(shown.unitId)
    })
  })

  // A selection the map made, or cleared, is a click of the table; the panel's own coming back is none.
  $effect(() => {
    const objectId = props.selectedObjectId
    untrack(() => {
      const event = selectionChangeEvent(selection, objectId, kindOfObject, Date.now())
      if (event !== null) send(event)
    })
  })

  // Scripted advice the open card shows for the first time: the call's record keeps when (`task.advice.shown`). Reported
  // once for each call: a report that is refused is said, and not sent again while this panel lives.
  const adviceReported = new Set<string>()
  $effect(() => {
    const shown = card
    if (!open || shown === null || shown.kind !== 'call' || shown.advice === null || !shown.advice.unreported) return
    untrack(() => {
      if (adviceReported.has(shown.id)) return
      adviceReported.add(shown.id)
      void outcomeOf(async () => await client.adviceShown(shown.id)).then(outcome => {
        if (!outcome.ok && !disposed) say(outcome.text)
      })
    })
  })

  // The selected call's row as last seen, so its card says who served it once it closed.
  $effect(() => {
    const shown = selection.selection
    const current = situation
    if (shown.kind !== 'call' || current === null) return
    const row = current.calls.find(call => call.id === shown.callId)
    if (row !== undefined) untrack(() => { lastSeenCall = row })
  })

  // The selected unit’s valid targets and current plan markers.
  let shownTargeting: string | null = null
  $effect(() => {
    const targeting = targetingFor(selectedUnit, options)
    const key = targeting === null ? null : JSON.stringify(targeting)
    if (key === shownTargeting) return
    shownTargeting = key
    untrack(() => props.onMapTargeting(targeting))
  })

  // A card opens at the top of the scrolling body, where it is seen, however far the lists were scrolled.
  $effect(() => {
    const shown = selectedObjectOf(selection.selection)
    untrack(() => { if (shown !== null) body?.scrollTo({ top: 0 }) })
  })

  // The camera centres clear of the docked panel or the open sheet, and of the ride.
  $effect(() => {
    const cover = mapCover
    untrack(() => props.onMapCover(cover))
  })

  // Where the ride shows the traffic from near by, no car comes out of nothing.
  $effect(() => {
    const point = riddenPoint
    untrack(() => props.onWatchMarks(point === undefined ? null : [point[0]!, point[1]!]))
  })

  // The ride ends with its unit.
  $effect(() => {
    if (ridingId !== null && (ridden === undefined || ridden.lifecycle !== 'active')) ridingId = null
  })

  // The map comes to the ridden unit when the ride opens, and follows when the unit drives out of its clear part; not when the operator moved the map away.
  const riddenMark = $derived(riddenCarId === null || props.movingMarks === null ? undefined : markOf(props.movingMarks, riddenCarId))
  const riddenPoint = $derived(ridden?.spatial.position?.point.coordinates ?? (riddenMark === undefined ? undefined : [riddenMark[1], riddenMark[2]] as const))
  $effect(() => {
    const view = props.mapView
    const point = riddenPoint
    const cover = mapCover
    if (view === null || point === undefined || surfaceWidth <= 0 || surfaceHeight <= 0) return
    const shown = shownClearOfPanel(view, { width: surfaceWidth, height: surfaceHeight }, cover, point)
    untrack(() => followRide(view, [point[0], point[1]], shown))
  })
</script>

<svelte:window onclickcapture={tapped} />

<section
  class="dispatch"
  data-mode={layout.mode}
  class:folded={!open}
  bind:this={root}
  style:width={layout.mode === 'docked' ? `${layout.widthPx}px` : null}
  style:height={layout.mode === 'sheet' && open ? `${layout.heightPx}px` : null}
  style:top={layout.mode === 'docked' ? `${panelTopClearancePx}px` : null}
  style:bottom={layout.mode === 'docked' ? null : '0px'}
  style:max-height={layout.mode === 'docked' ? `${Math.max(0, surfaceHeight - panelTopClearancePx - panelBottomClearancePx)}px` : null}
  style:padding-bottom={layout.mode === 'sheet' && open ? `${panelBottomClearancePx}px` : null}
  style:right={layout.mode === 'docked' ? `${panelEdgeGapPx}px` : '0px'}
  aria-label={dispatchWords.panel}
>
  {#if !open}
    <div class="folded">
      <button type="button" class="tab" onclick={act(() => { sheetOpenedByOperator = true })}>
        <strong>{situation === null ? dispatchWords.panel : edgeTabText(situation)}</strong>
        {#if receipts[0] !== undefined}<span class="receipt-line">{receiptText(receipts[0])}</span>{/if}
      </button>
      {#if receipts[0] !== undefined && receiptUndoable(receipts[0], nowMs)}
        {@const latest = receipts[0]}
        <button type="button" class="undo" disabled={unitPending} onclick={act(() => undo(latest.unitIds, latest.commandId))}>{latest.undo}</button>
      {/if}
    </div>
  {:else}
    <header class="head">
      <h2>{dispatchWords.panel}</h2>
      {#if layout.mode === 'sheet'}<button type="button" class="fold" aria-label={dispatchWords.close} onclick={act(fold)}>⌄</button>{/if}
    </header>
    {#if problem !== null}
      <p class="problem" role="alert">{problem} <button type="button" onclick={() => { void readSituation() }}>{dispatchWords.retry}</button></p>
    {/if}
    {#if situation === null}
      {#if problem === null}<p class="loading">{dispatchWords.loading}</p>{/if}
    {:else}
      <div class="body" bind:this={body}>
        <div class="selection" aria-busy={unitPending}>
          {#if card !== null}
            <SelectionCard
              {card}
              {unitPending}
              {feedback}
              {feedbackKey}
              {icon}
              confirming={confirming !== null && confirming === card.id}
              back={act(() => send({ kind: 'back' }))}
              targetRow={(target: Stop) => send({ kind: 'target-row', target })}
              removeStop={(stopId: string) => send({ kind: 'stop', stopId })}
              recall={(unitId: string) => { void editUnit(unitId, async () => await client.recall(unitId), { unitIds: [unitId], target: situation === null ? dispatchWords.panel : situation.words.return, undoable: false }) }}
              ride={rideTapped}
              goOn={act((unitId: string) => { void editUnit(unitId, async () => await client.halt(unitId, false)) })}
              riding={ridingId !== null && ridingId === card.id}
              undo={act((unitId: string, commandId: string) => undo([unitId], commandId))}
              explain={say}
              order={act(order)}
              toggleChip={act(toggleChip)}
              refresh={act((callId: string) => { void pin(callId) })}
              askClose={act((callId: string) => { confirming = callId })}
              cancelClose={act(() => { confirming = null })}
              closeTask={act((taskId: string) => { confirming = null; void command(async () => await client.closeTask(taskId), null) })}
              ask={act((taskId: string, question: string) => { void command(async () => await client.ask(taskId, question), null) })}
              setType={act((taskId: string, type: string) => { void command(async () => await client.setType(taskId, type), null) })}
              sendProposed={act((callId: string) => { void sendProposed(callId) })}
              setSite={act((siteId: string, accepting: boolean) => { void command(async () => await client.setSite(siteId, accepting), null) })}
            />
          {:else}
            <p class="hint">{emptySelectionText(situation.words)}</p>
            {#if feedback !== null}{#key feedbackKey}<p class="problem said" role="alert">{feedback}</p>{/key}{/if}
          {/if}
        </div>
        {#if lists !== null}
          <div class="lists">
            <OverviewLists view={lists} {icon} open={act(openRow)} />
            {#if lists.contacts && !lists.folded}
              <ContactsSection heading={neutralLexicon.tracks} empty={neutralLexicon.noTracks} rows={contacts} {icon} open={act(openRow)} />
            {/if}
          </div>
        {/if}
      </div>
      {#if missingArtwork !== null}<p class="artwork">{missingArtwork}</p>{/if}
      {#if receipts.length > 0}
        {@const latest = receipts[0]!}
        <div class="footer">
          <p class="receipt-line latest" role="status">{receiptText(latest)}</p>
          {#if receiptUndoable(latest, nowMs)}<button type="button" class="undo" disabled={unitPending} onclick={act(() => undo(latest.unitIds, latest.commandId))}>{latest.undo}</button>{/if}
        </div>
      {/if}
    {/if}
  {/if}
</section>

<!-- One frame for all rides: only its head is made anew for another. -->
<RideFrame layout={rideLabel === null ? null : rideLayout} label={rideLabel ?? ''} header={rideHeader} placeSets={situation?.features.placeSets} />
{#snippet rideHeader(link: RideLink)}
  {#if ridden !== undefined && riddenRow !== undefined}
    {#key ridden.id}
      <RideAlong
        {link}
        unit={ridden}
        flies={riddenRow.travels === 'direct'}
        model={riddenRow.describedBy}
        marks={props.movingMarks}
        commands={riddenRow.commandedBy === null}
        waits={still}
        halt={(unitId: string, halted: boolean, byHand?: true) => outcomeOf(async () => await client.halt(unitId, halted, byHand))}
        place={(unitId: string, place: HandPlace) => outcomeOf(async () => await client.place(unitId, geoPointFromLonLat(place.at[0], place.at[1]), place.speedMps))}
        close={() => { ridingId = null }}
      />
    {/key}
  {:else if riddenCarId !== null && ridden === undefined && props.movingMarks !== null}
    {#key riddenCarId}
      <RideCar
        {link}
        markId={riddenCarId}
        marks={props.movingMarks}
        units={props.objects.filter(object => object.lifecycle === 'active' && situation?.units.some(unit => unit.id === object.id && unit.travels !== 'direct'))}
        modelOf={(unitId: string) => situation?.units.find(unit => unit.id === unitId)?.describedBy}
        close={leaveCar}
      />
    {/key}
  {/if}
{/snippet}

{#if decision !== undefined}
  <DispatchDecision title={decisionTitle} text={decisionText} actions={decisionActions} cancel={() => send({ kind: 'decide', choice: 'cancel' })} />
{/if}

<style>
  /* Its offsets, width and the open sheet's height come from dispatch-layout.ts. */
  .dispatch {
    position: absolute;
    z-index: 15;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: color-mix(in srgb, var(--panel) 97%, transparent);
    box-shadow: 0 10px 30px rgba(16, 24, 40, .22);
    color: var(--text);
    font-size: 13px;
    line-height: 16px;
    pointer-events: auto;
  }
  /* The open sheet keeps its footer above the World status line (the clock chip) drawn over its bottom edge. */
  .dispatch[data-mode='sheet'] { left: 0; border-radius: 10px 10px 0 0; }
  .dispatch[data-mode='sheet'].folded { left: auto; padding: 0; border-radius: 10px 0 0 0; }
  .head { flex: none; display: flex; align-items: center; gap: 8px; }
  h2 { flex: 1; margin: 0; font-size: 12px; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  /* The card and the lists scroll as one, so a card gets the room it needs; the title and the receipt footer stay in place. */
  .body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 6px; }
  .selection, .lists { flex: none; }
  .lists { display: grid; align-content: start; gap: 4px; }
  .hint { margin: 0; padding: 10px 8px; border: 1px dashed var(--border); border-radius: 8px; color: var(--muted); }
  .loading { margin: 0; color: var(--muted); }
  .problem { margin: 0; color: var(--critical); }
  /* Said again: a short highlight, so a repeated answer is seen to come; none where motion is reduced. */
  .said { animation: said 700ms ease-out; }
  @keyframes said { from { background: color-mix(in srgb, var(--critical) 18%, transparent); } }
  @media (prefers-reduced-motion: reduce) { .said { animation: none; } }
  .artwork { flex: none; margin: 0; color: var(--warning); font-size: 11px; }
  button { min-height: 44px; min-width: 44px; padding: 4px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel); color: inherit; font: inherit; font-size: 12px; cursor: pointer; touch-action: manipulation; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  /* The folded sheet: its tab opens it; beside the tab, never inside it, the latest receipt's Undo while it lasts. */
  .folded { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .folded .undo { margin-right: 8px; }
  .tab { display: grid; gap: 2px; padding: 8px 14px; border: 0; border-radius: 10px 0 0 0; background: transparent; text-align: left; }
  .receipt-line { color: var(--muted); font-size: 11px; }
  .footer { flex: none; display: flex; align-items: center; gap: 6px; min-width: 0; }
  .receipt-line.latest { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .undo { flex: none; border-color: var(--accent); color: var(--accent); font-weight: 650; }
  .fold { font-size: 18px; line-height: 1; }
</style>
