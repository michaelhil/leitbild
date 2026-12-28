import type { ActorId, IsoTimestamp, SceneId } from '../../src/core/model/index.ts'
import { compileLfr } from '../../src/engines/lead-plant/laws/definition.ts'
import { firstThing, leadState } from '../../src/engines/lead-plant/laws/list.ts'
import { lfrControls } from '../../src/engines/lead-plant/laws/model.ts'
import { validatePlantWrite, type ProcessVariableValue, type VariablePath } from '../../src/engines/lead-plant/laws/plant-kit.ts'
import { alarmsAsk, followersOf, unitAlerts } from '../../src/engines/lead-plant/laws/projection.ts'
import { lfrRuntimeId } from '../../src/engines/lead-plant/laws/sim/constants.ts'
import { controlOrders, resetTrip, tripReset } from '../../src/engines/lead-plant/laws/sim/orders.ts'
import { unitSaveSchema, type UnitSave } from '../../src/engines/lead-plant/laws/sim/saves.ts'
import { createLfrUnit } from '../../src/engines/lead-plant/laws/sim/unit.ts'

// One LFR-01 unit without its page, operated as a person and an instructor operate it.

export const plant = compileLfr('LFR-01'), at = '2026-01-01T00:00:00.000Z' as IsoTimestamp
export const operate = (saved?: UnitSave) => {
  const unit = createLfrUnit({ plant, sceneId: 'run:whole-plant' as SceneId, ...(saved === undefined ? {} : { saved }) })
  const { runtime, protection } = unit.instance
  const read = (path: string): number => Number(runtime.readVariable(path as VariablePath))
  return {
    read,
    /** What everybody reads: the same, as the unit's meters show it. */
    shown: (path: string): ProcessVariableValue => unit.meters.runtime.readVariable(path as VariablePath),
    /** The unit itself, for a test that reads its rules. */
    instance: unit.instance,
    is: (path: string): boolean => runtime.readVariable(path as VariablePath) === true,
    /** A person's order goes the way of a press on the screen, and one that is refused fails the test. An event's goes straight in. */
    order: (path: string, value: ProcessVariableValue): void => {
      const control = lfrControls.find(control => control.path === path)
      const orders = control === undefined ? [{ path: path as VariablePath, value }] : controlOrders(unit.asked, path, control.form === 'press' ? undefined : value)
      if (control !== undefined) for (const { path, value } of orders) {
        const verdict = validatePlantWrite({ system: plant, runtime, protection, payload: { plantId: 'unit', path, value }, origin: 'person' })
        if (!verdict.accepted) throw new Error(`${path} refused: ${verdict.reason}`)
      }
      for (const { path, value } of orders) runtime.writeCommand({ type: 'setVariable', path, value })
    },
    /** The reset as the screen gives it; one that is refused fails the test. */
    reset: (): void => { resetTrip(unit.instance, { sceneId: 'run:whole-plant' as SceneId, sourceRuntimeId: lfrRuntimeId, actorId: 'person:tester' as ActorId }) },
    /** Runs on, and looks at the unit once a second. A unit that ends says why. */
    run: (seconds: number, look: () => void = () => {}): void => {
      for (let second = 0; second < seconds; second++) {
        unit.advance(1_000, () => at)
        if (unit.halt() !== undefined) throw new Error(unit.halt()!.why)
        look()
      }
    },
    firstCause: () => protection.snapshot().trips.find(trip => trip.firstOut)?.title,
    alarms: () => protection.snapshot().alarms.filter(alarm => alarm.active).map(alarm => alarm.title),
    /** The lines a person sees, those that are over left out. */
    lines: () => unitAlerts('unit', unit.instance, at).filter(({ returned }) => returned !== true).map(({ message }) => message),
    /** The lines that are over, as a person sees them. */
    over: () => unitAlerts('unit', unit.instance, at).filter(({ returned }) => returned === true).map(({ message }) => message),
    /** The lines that call: nobody has acknowledged them, or what came under them since. */
    calling: () => unitAlerts('unit', unit.instance, at).filter(({ acknowledged }) => !acknowledged).map(({ message }) => message),
    /** The lines the page folds away: acknowledged, and nothing new for a while. */
    standing: () => unitAlerts('unit', unit.instance, at).filter(({ standing }) => standing === true).map(({ message }) => message),
    /** One line acknowledged, with what stands under it, as the screen does it. */
    acknowledge: (start: string): void => {
      const line = unitAlerts('unit', unit.instance, at).find(({ message }) => message.startsWith(start))!
      for (const id of [line.id, ...followersOf('unit', unit.instance, line.id, at)]) protection.applyLifecycleAction({ sceneId: 'run:whole-plant' as SceneId, sourceRuntimeId: lfrRuntimeId, actorId: 'person:tester' as ActorId, id, action: 'acknowledge', elapsedMs: runtime.elapsedMs() })
    },
    /** What the alarms ask for, beside the list. */
    asks: () => alarmsAsk(unit.instance, unitAlerts('unit', unit.instance, at).filter(({ returned }) => returned !== true)).map(({ title }) => title),
    /** What the unit shows where there is room for one thing: its title, or its text where it is a fact of the list. */
    first: () => { const first = firstThing(unit.list(), alarmsAsk(unit.instance, unitAlerts('unit', unit.instance, at).filter(({ returned }) => returned !== true))); return first?.title ?? first?.text },
    leadState: () => leadState(unit.instance)?.id,
    tripCount: () => protection.snapshot().trips.filter(trip => trip.active || trip.latched).length,
    /** The list after a trip, as the screen shows it, and the procedure it names. */
    list: () => unit.list()!, procedure: () => unit.procedure()?.id,
    /** Why the trip cannot be reset now, if so. */
    resetRefused: () => tripReset(unit.instance)?.refused,
    save: (): UnitSave => unitSaveSchema.parse(structuredClone(unit.save())),
  }
}
