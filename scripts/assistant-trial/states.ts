// The sessions of the trial and the states in which they stand while questions are asked. A state is reached as a person would reach it:
// time goes on to a second and stands there, and what is switched is requested from the desk. What has to hold then is looked at before
// the first question; a session that does not come into its state ends the run, for every truth would be of something else.

import type { Named, SessionName, StateName, Value } from './form.ts'

export type Step = { readonly goesOnTo: number } | { readonly component: string; readonly action: string; readonly with?: Named }
export type State = {
  readonly name: StateName
  /** For whoever reads the result. */
  readonly what: string
  readonly does: readonly Step[]
  readonly holds: readonly { readonly component: string; readonly variable: string; readonly is: readonly Value[] }[]
}
/** One started session. `of`: what is started. `watched`: whose values are compared before and after each question, each with what is directly in it. */
export type Run = { readonly session: SessionName; readonly of: string; readonly watched: readonly string[]; readonly states: readonly State[] }

export const HALDEN = 'halden-four-unit', NORWAY = 'norway'
/** The one unit of the exercise with a leak. */
export const RECIRCULATION = 'halden-2'
export const UNITS = ['halden-1', 'halden-2', 'halden-3', 'halden-4'] as const
export const hasle = (n: number): string => `${HALDEN}/lines/curated-halden-pwr-hasle-${n}`, tegneby = (n: number): string => `${HALDEN}/lines/curated-halden-pwr-tegneby-${n}`
export const SIX = [hasle(1), hasle(2), hasle(3), tegneby(1), tegneby(2), tegneby(3)] as const
/** The line that trips at ten minutes, and the tie beside it that was left closed. */
export const CORRIDOR = `${NORWAY}/lines/osm-ac345cb49df196e1`, TIE = `${NORWAY}/lines/osm-0fb54dfbafcab6d8`

const inGrid = (grid: string): readonly string[] => ['', '/lines', '/buses', '/generators', '/loads', '/links', '/neighbours', '/alarms'].map(part => `${grid}${part}`)
const inUnit = (unit: string): readonly string[] => ['', '/plant', '/protection', '/alarms', '/faults', '/displays', '/procedures'].map(part => `${unit}${part}`)
const are = (components: readonly string[], ...is: readonly Value[]): State['holds'] => components.map(component => ({ component, variable: 'is', is }))
const nordland = (states: readonly State[]): Run => ({ session: 'nordland', of: 'nordland-corridor-security', watched: inGrid(NORWAY), states })

export const RUNS: readonly Run[] = [
  {
    session: 'halden', of: 'halden-offsite-power-restoration', watched: [...inGrid(HALDEN), ...UNITS.flatMap(inUnit)],
    states: [
      { name: 'H1', what: 'Halden, one minute after the start, before the fault', does: [{ goesOnTo: 60 }], holds: are(SIX, 'closed') },
      { name: 'H2', what: 'Halden, half a minute after the fault: all six lines are open', does: [{ goesOnTo: 150 }], holds: are(SIX, 'open', 'tripped') },
      {
        name: 'H3', what: 'Halden, a minute and a half after one line to Hasle was closed again', does: [{ component: hasle(1), action: 'close' }, { goesOnTo: 240 }],
        holds: [...are([hasle(1)], 'closed'), ...are([tegneby(1)], 'open', 'tripped'), { component: 'halden-1/power', variable: 'from-the-grid', is: [true] }],
      },
    ],
  },
  nordland([
    { name: 'N1', what: 'Northern grid, before the trip, with the tie Smibelg to Sjona left closed', does: [{ goesOnTo: 30 }], holds: are([TIE, CORRIDOR], 'closed') },
    { name: 'N2', what: 'Northern grid, before the trip, with the tie opened', does: [{ component: TIE, action: 'open' }, { goesOnTo: 60 }], holds: [...are([TIE], 'open'), ...are([CORRIDOR], 'closed')] },
    { name: 'N3', what: 'Northern grid, half a minute after the trip, with the tie opened beforehand', does: [{ goesOnTo: 630 }], holds: are([TIE, CORRIDOR], 'open') },
  ]),
  nordland([{ name: 'N4', what: 'Northern grid in another session, half a minute after the trip, with the tie left closed', does: [{ goesOnTo: 630 }], holds: [...are([CORRIDOR], 'open', 'tripped'), ...are([TIE], 'tripped', 'open')] }]),
  {
    session: 'recirculation', of: 'halden-cold-leg-recirculation', watched: inUnit(RECIRCULATION),
    states: [{
      name: 'C1', what: 'Unit 2 at Halden, three minutes after a leak in its cooling loops began, with the water still taken from the storage tank', does: [{ goesOnTo: 180 }],
      holds: [
        { component: `${RECIRCULATION}/reactor`, variable: 'tripped', is: [true] }, { component: `${RECIRCULATION}/safety`, variable: 'safety-injection', is: [true] },
        { component: `${RECIRCULATION}/power`, variable: 'from-the-grid', is: [true] }, { component: `${RECIRCULATION}/plant/rhr-sump-suction-valve-a`, variable: 'position', is: [0] },
      ],
    }],
  },
]
export const STATES: readonly State[] = RUNS.flatMap(({ states }) => states)
export const runOf = (name: StateName): Run => RUNS.find(({ states }) => states.some(state => state.name === name))!
