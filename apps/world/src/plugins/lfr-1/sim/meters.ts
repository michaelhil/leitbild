import { canonicalOf, type PlantInstance, type PlantRuntime, type VariablePath } from '../plant-kit.ts'

type Snapshot = ReturnType<PlantRuntime['readVariableSnapshot']>
type Handle = Parameters<PlantRuntime['readVariableSnapshotHandle']>[0]

/** A temperature in tenths, on the same side of the half degree as before: a display that writes whole degrees then writes the same ones. */
const tenths = (degC: number): number => {
  const near = Math.round(10 * degC) / 10
  return Math.round(near) === Math.round(degC) ? near : Math.round(10 * degC - Math.sign(near - degC)) / 10
}

/** A reading with the digits its display writes (quantity-text.ts), a hot temperature with one more, and one that is read over decades with three. */
export const asShown = (value: number, unit: string, overDecades: boolean): number => {
  if (overDecades) return Number(value.toPrecision(3))
  const size = Math.abs(value)
  if (unit === 'degC' && size >= 100) return tenths(value)
  // Adding zero turns the zero with a minus into a plain one.
  return Number(value.toFixed(size >= 100 ? 0 : size >= 10 ? 1 : size >= 1 ? 2 : 3)) + 0
}

/**
 * The unit as its meters show it: what a person, an AI agent, a procedure and the recording read. The calculation knows each
 * number to its last digit, and with all of them the one steam generator that leaks would differ from the other seven at
 * once, which no meter shows. The rules go on judging the unit itself. An order is what it was set to.
 */
export const metersOf = (instance: PlantInstance): PlantInstance => {
  const { runtime, plant } = instance
  const overDecades = new Set(plant.graph.variables.filter(({ descriptor }) => {
    const span = descriptor.limits?.instrumentSpan
    return span !== undefined && span.min > 0 && span.max / span.min >= 1_000
  }).map(({ path }) => path))
  const show = (snapshot: Snapshot): Snapshot => {
    if (typeof snapshot.value !== 'number' || snapshot.writable) return snapshot
    const value = asShown(snapshot.value, snapshot.unit, overDecades.has(snapshot.path))
    return { ...snapshot, value, canonicalValue: canonicalOf(value, snapshot.unit) }
  }
  const snapshotOf = (path: VariablePath): Snapshot => show(runtime.readVariableSnapshot(path)), snapshotAt = (handle: Handle): Snapshot => show(runtime.readVariableSnapshotHandle(handle))
  return { ...instance, runtime: {
    ...runtime,
    readVariable: path => snapshotOf(path).value, readVariableHandle: handle => snapshotAt(handle).value,
    readVariableSnapshot: snapshotOf, readVariableSnapshotHandle: snapshotAt,
    snapshot: () => { const whole = runtime.snapshot(); return { ...whole, variables: whole.variables.map(show) } },
  } }
}
