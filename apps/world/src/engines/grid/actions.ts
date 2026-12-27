// What may be requested of the components of a grid, as the orders the law carries out. The law refuses with its reason what cannot be;
// a refusal changes nothing.
import type { Data, Named } from '@leitbild/scenario'
import type { CommandEnvelope } from '../../core/model/index.ts'
import { applyGridCommand } from '../../plugins/electric-grid/runtime/apply-command.ts'
import type { Grid } from './law.ts'
import type { Asset, Group } from './names.ts'
import { alarmName, islandName } from './variables.ts'

type Order = { readonly is: string; readonly told: string; readonly sends?: (sent: Named<Data>) => Named<unknown> }
const ORDERS: { readonly [group in Group]?: Named<Order> } = {
  lines: {
    open: { is: 'open-branch', told: 'It is open.' },
    close: { is: 'close-branch', told: 'It is closed.' },
    derate: { is: 'derate-branch', told: 'It may carry less now.', sends: ({ to }) => ({ availability: to }) },
    'clear derating': { is: 'clear-derate', told: 'It may carry its full rating again.' },
    reset: { is: 'reset-branch-protection', told: 'Its protection is reset. It is open, and can be closed.' },
  },
  generators: {
    dispatch: { is: 'dispatch-generator', told: 'It goes to what it was ordered, as fast as it can.', sends: ({ to }) => ({ targetMw: to }) },
    start: { is: 'start-generator', told: 'It starts, and joins the grid when it is ready.' },
    stop: { is: 'stop-generator', told: 'It is stopped.' },
    trip: { is: 'trip-generator', told: 'It is off the grid.' },
    reset: { is: 'reset-generator-trip', told: 'Its protection is reset. It can be started.' },
    'set availability': { is: 'set-generator-availability', told: 'What it can give at most is set.', sends: ({ to }) => ({ availableMw: to }) },
  },
  loads: {
    shed: { is: 'shed-load', told: 'It is served less now.', sends: ({ to, emergency }) => ({ targetDemandMw: to, emergency: emergency === true }) },
    restore: { is: 'restore-load', told: 'It is served in full again.' },
  },
  links: {
    order: { is: 'set-hvdc-setpoint', told: 'It goes to the power ordered, as fast as it may.', sends: ({ power }) => ({ setpointMw: power }) },
    block: { is: 'block-hvdc', told: 'It is blocked.' },
    deblock: { is: 'deblock-hvdc', told: 'It runs at 0 MW, and can be ordered.' },
    trip: { is: 'trip-hvdc', told: 'It is off.' },
    reset: { is: 'reset-hvdc-trip', told: 'Its protection is reset. It is blocked.' },
  },
  neighbours: { 'order export': { is: 'set-external-exchange', told: 'The exchange goes to what was ordered.', sends: ({ to }) => ({ scheduledExportMw: to }) } },
}

/** An order for the law, and what whoever requested it is told. */
export type Ordered = { readonly kind: string; readonly payload: Named<unknown>; readonly told: string }
export const orderOf = ({ group, id }: Asset, action: string, sent: Named<Data>): Ordered | undefined => {
  const order = ORDERS[group]?.[action]
  return order && { kind: `world.electric-grid.${order.is}`, payload: { assetId: id, ...order.sends?.(sent) }, told: order.told }
}
/** Of the islands: a stage of load shedding, restored or made ready again. */
export const stageOrder = (grid: Grid, action: string, { island, stage }: Named<Data>): Ordered => {
  const there = grid.islandPlan?.islands ?? [], found = there.find(({ id }) => islandName(id) === island)
  if (found === undefined) throw new Error(`there is no island "${island}"; there are: ${there.map(({ id }) => islandName(id)).join(', ')}`)
  return { kind: `world.electric-grid.${action === 'restore stage' ? 'restore' : 'rearm'}-lfdd-stage`, payload: { islandId: found.id, stageId: stage },
    told: action === 'restore stage' ? 'What this stage shed is served again. The stage does not act until it is made ready again.' : 'The stage is ready to act again.' }
}
/** Of the alarms, each by its name in the list. */
export const alarmOrder = (grid: Grid, action: string, { alarms, seconds, why }: Named<Data>, nameById: ReadonlyMap<string, string>): Ordered => {
  const byName = new Map([...grid.alarms.records.keys()].map(id => [alarmName(id, nameById), id]))
  const alarmIds = (alarms as string[] | undefined ?? []).map(name => {
    const id = byName.get(name)
    if (id === undefined) throw new Error(`there is no alarm "${name}"; the variable "each" names them`)
    return id
  })
  return { kind: 'world.electric-grid.alarm.lifecycle', payload: { alarmIds, action, ...(seconds === undefined ? {} : { shelveSeconds: seconds }), ...(why === undefined ? {} : { reason: why }) },
    told: { acknowledge: 'They are acknowledged.', shelve: 'They are shelved.', unshelve: 'They are no longer shelved.' }[action]! }
}

/** Carries an order out. It fails with the law's reason, and then nothing is changed. */
export const carryOutOn = (grid: Grid, { kind, payload }: Ordered): void => {
  // The law reads only these two of what its old callers sent.
  const answer = applyGridCommand(grid, { kind, payload } as unknown as CommandEnvelope)
  if (!answer.ok) throw new Error(answer.reason)
}
