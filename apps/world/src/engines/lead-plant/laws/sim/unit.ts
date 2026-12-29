import type { IsoTimestamp, SceneId } from '../../../../core/model/index.ts'
import { savedStateRefusal, type PluginRuntimeEvent } from '../../../../simulation/protocol.ts'
import { factsNow, factsOfStart, isShutDown, isStarting, leadState, partWasTooHot, procedureNow, startGoesOn, tripIsDue, type Fact } from '../list.ts'
import { afterTripProcedures, gasProcedure, gasProcedureAlarms, inletProcedure, inletProcedureAlarms, leadStates, outletProcedure, outletProcedureAlarms } from '../plant/after-trip.ts'
import { createPerformance, createProtection, createRamps, createValueTable, type CompiledPlant, type PlantInstance, type PlantRuntime, type VariablePath } from '../plant-kit.ts'
import { stepMs } from '../plant/graph.ts'
import { repairs } from '../plant/repairs.ts'
import { lfrRuntimeId } from './constants.ts'
import { metersOf } from './meters.ts'
import { eventOrders, type Read } from './orders.ts'
import { stateLayout, type Orders } from './physics/contract.ts'
import { readPlant, stepPlant } from './physics/plant.ts'
import { startState } from './physics/state.ts'
import { doneIn } from './physics/work.ts'
import { anotherVersion, operationsKept, sheetLinesKept, type Operation, type SheetLine, type UnitHalt, type UnitSave } from './saves.ts'
import { plantVersion } from './version.ts'

/** Pushbuttons: pressed for one step, in which the rules see them, and then released. */
const pushbuttons = ['PROT.manualTrip', 'TG.trip', 'DGA.start', 'DGB.start', 'DGA.stop', 'DGB.stop', 'GCB.close', 'GCB.open', ...repairs.map(({ order }) => order)] as ReadonlyArray<string> as ReadonlyArray<VariablePath>

export interface LfrUnit {
  /** The unit itself, for its rules. */
  readonly instance: PlantInstance & { readonly protection: NonNullable<PlantInstance['protection']> }
  /** The unit as its meters show it, for everybody who reads it. */
  readonly meters: PlantInstance
  /** Runs the unit on by so much scene time, its rules judged after every step. */
  readonly advance: (elapsedMs: number, now: () => IsoTimestamp) => ReadonlyArray<PluginRuntimeEvent>
  readonly save: () => UnitSave
  readonly halt: () => UnitHalt | undefined
  /** How it stands, fact by fact, while the reactor is shut down. */
  readonly list: () => ReadonlyArray<Fact> | undefined
  /** The procedure that fits the unit as it stands now, if one does. */
  readonly procedure: () => ReturnType<typeof procedureNow> | typeof gasProcedure | typeof outletProcedure | typeof inletProcedure | undefined
  /** What a path reads, or, for an order still waiting for the next step, what it will read. */
  readonly asked: Read
  /** Keeps what a person or an AI agent did, for the operations log. */
  readonly note: (operation: Operation) => void
  /** What they did, the latest last. */
  readonly operations: () => ReadonlyArray<Operation>
  /** The log sheet: a line for every hour since the reactor was shut down, the latest last and still growing. */
  readonly sheet: () => ReadonlyArray<SheetLine>
}

/** One running unit: its values, its calculation and its rules, new or as a save left them. */
export const createLfrUnit = (config: { readonly plant: CompiledPlant; readonly sceneId: SceneId; readonly saved?: UnitSave }): LfrUnit => {
  const { plant, saved } = config
  if (saved !== undefined && saved.plantVersion !== plantVersion(plant)) throw savedStateRefusal(anotherVersion)
  const start = plant.ownCalculation!.operatingPointValues
  const table = createValueTable(plant, (_component, path) => start.get(path)!, undefined, saved?.waiting.map(({ path, value }) => ({ type: 'setVariable', path, value })))
  const writable = plant.graph.variables.filter(variable => variable.descriptor.writable).map(variable => variable.path)
  for (const { path, value } of saved?.orders ?? []) table.write(path, value)
  let physics = saved?.physics ?? startState()
  let elapsed = saved?.elapsedMs ?? 0, remainder = saved?.remainderMs ?? 0
  let halt = saved?.halt
  const orders: Orders = path => table.read(path as VariablePath)
  const show = (): void => { const read = readPlant(physics, orders); for (const path in read) table.write(path as VariablePath, read[path]!) }
  show()

  const step = (): void => {
    for (const path of pushbuttons) table.write(path, false)
    table.applyQueuedCommands()
    const { work } = physics
    physics = stepPlant(physics, orders, stepMs / 1_000)
    // People who were out are done: what they mended is right again, as when an instructor takes it back.
    for (const id of doneIn(work, physics.work)) {
      const { back } = repairs.find(repair => repair.id === id)!
      if (back !== undefined) for (const { path, value } of eventOrders(orders, back, '')) table.write(path, value)
    }
    const { stoppedAt } = physics.primary.rods
    if (stoppedAt > 0) table.write('CORE.rodDemand' as VariablePath, Math.round(1_000 * stoppedAt) / 10)
    show()
    elapsed += stepMs
  }
  const steps = (elapsedMs: number, afterEach: () => void): number => {
    let simulatedMs = 0
    for (remainder += elapsedMs; remainder >= stepMs; remainder -= stepMs) {
      step()
      simulatedMs += stepMs
      afterEach()
    }
    return simulatedMs
  }

  const runtime: PlantRuntime = {
    tick: () => { throw new Error('LFR-01 is stepped with its rules, by its unit') },
    elapsedMs: () => elapsed,
    advancedMs: () => elapsed + remainder,
    resolveVariableHandle: table.resolve,
    readVariable: table.read,
    readVariableHandle: table.readHandle,
    readVariableSnapshot: table.snapshotVariable,
    readVariableSnapshotHandle: table.snapshotHandle,
    writeCommand: table.queueCommand,
    pwrTransientDiagnostics: () => { throw new Error('LFR-01 has no pressurised water circuit to diagnose') },
    snapshot: () => ({ graphSpecId: String(plant.graph.specId), variablePaths: plant.graph.variables.map(({ path }) => path), elapsedMs: elapsed, remainderMs: remainder, queuedCommands: table.queuedCommands(), variables: table.snapshot() }),
    checkpoint: () => ({ modelDigest: plant.modelDigest, elapsedMs: elapsed, remainderMs: remainder, queuedCommands: table.queuedCommands(), values: table.snapshotValues() }),
  }
  const protection = createProtection({ system: plant, protection: plant.automation, ...(saved === undefined ? {} : { restoredSnapshot: saved.protection }) })
  const performance = createPerformance()
  const instance = { plant, runtime, protection, performance, ramps: createRamps({ runtime }) }, meters = metersOf(instance)

  let operations: ReadonlyArray<Operation> = saved?.operations ?? []
  const read = (path: string): number => Number(table.read(path as VariablePath))
  let sheet: ReadonlyArray<SheetLine> = saved?.sheet ?? []
  const atPower = (): boolean => read('CORE.shutDown') !== 1 && read('CORE.starting') !== 1
  let wasAtPower = atPower()
  const writeSheet = (): void => {
    // It begins with the trip and goes on through a start: a start given up is still the same shutdown. Once the lead is hot it stands
    // still, to be looked back on, until a person asks for a load. The next trip begins a new one.
    if (atPower()) { wasAtPower = true; if (sheet.length > 0 && read('TG.loadSetByTrip') !== 1) sheet = []; return }
    if (wasAtPower) { wasAtPower = false; sheet = [] }
    const last = sheet.at(-1)
    const coldestC = read('COLD.coldestLead'), hottestC = read('COLD.hottestLead')
    if (last !== undefined && elapsed - last.elapsedMs < 3_600_000) {
      // A peak of a minute is kept too.
      if (coldestC < last.coldestC || hottestC > last.hottestC) sheet = [...sheet.slice(0, -1), { ...last, coldestC: Math.min(last.coldestC, coldestC), hottestC: Math.max(last.hottestC, hottestC) }]
      return
    }
    sheet = [...sheet, {
      elapsedMs: elapsed, coldestC, hottestC, damperPercent: read('DMP.position'),
      decayKw: read('CORE.decayHeat'), waterKw: read('COLD.heatToWater'), airKw: read('RVAC.heat'), heaterKw: read('VESSEL.heaterPower'),
    }].slice(-sheetLinesKept)
  }

  const shutDownForH = (): number => (elapsed - (sheet[0]?.elapsedMs ?? elapsed)) / 3_600_000

  return {
    instance, meters,
    advance: (elapsedMs, now) => {
      if (halt !== undefined) return []
      const events: PluginRuntimeEvent[] = []
      const from = globalThis.performance.now()
      try {
        const simulatedMs = steps(elapsedMs, () => {
          writeSheet()
          events.push(...protection.evaluate({ runtime, elapsedMs: elapsed, sceneId: config.sceneId, sourceRuntimeId: lfrRuntimeId }))
        })
        performance.record({ wallMs: globalThis.performance.now() - from, simulatedMs })
      } catch (error) {
        halt = { at: now(), elapsedMs: elapsed, why: error instanceof Error ? error.message : String(error) }
      }
      return events
    },
    save: () => ({
      plantId: plant.id, layout: stateLayout, plantVersion: plantVersion(plant), elapsedMs: elapsed, remainderMs: remainder,
      orders: writable.map(path => ({ path, value: table.read(path) })),
      waiting: table.queuedCommands().map(({ path, value }) => ({ path, value })),
      physics, protection: structuredClone(protection.snapshot()), operations: [...operations], sheet: [...sheet],
      ...(halt === undefined ? {} : { halt }),
    }),
    halt: () => halt,
    note: operation => { operations = [...operations, operation].slice(-operationsKept) },
    operations: () => operations,
    sheet: () => sheet,
    list: () => {
      if (startGoesOn(instance)) return factsOfStart(instance)
      const lead = isShutDown(instance) ? leadState(instance) : undefined
      return lead === undefined ? undefined : factsNow(instance, lead, partWasTooHot(instance), shutDownForH())
    },
    procedure: () => {
      if (isShutDown(instance) || isStarting(instance)) return procedureNow(read, shutDownForH(), leadState(instance) === leadStates.between)
      // At power with two or more lead pumps off the reactor is about to trip, and must be tripped by hand if it does not: the first step after a trip.
      if (tripIsDue(read)) return afterTripProcedures.trip
      const stands = new Set(protection.snapshot().alarms.filter(alarm => alarm.active).map(alarm => String(alarm.ruleId)))
      // A start ends when the lead is hot, but its procedure goes on until a person asks for a load.
      return gasProcedureAlarms.some(id => stands.has(id)) ? gasProcedure : outletProcedureAlarms.some(id => stands.has(id)) ? outletProcedure : inletProcedureAlarms.some(id => stands.has(id)) ? inletProcedure : startGoesOn(instance) ? afterTripProcedures.start : undefined
    },
    asked: path => [...table.queuedCommands()].reverse().find(command => String(command.path) === path)?.value ?? table.read(path as VariablePath),
  }
}
