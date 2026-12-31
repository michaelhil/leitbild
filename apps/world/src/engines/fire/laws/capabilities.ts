import { z } from 'zod'
import { commandResultSchema } from '../../../core/model/index.ts'
import { defineSimulationCommandCapability } from '../../../simulation/capabilities.ts'
import type { SimulationCapability } from '../../../simulation/protocol.ts'
import { FIRE_KINDS } from './model.ts'

export const FIRE_IGNITE = 'world.fire.ignite'

const kinds = FIRE_KINDS.join(', ')
/** A word's refusal in plain words: one sentence when it is not stated, another when it is not what it must be. */
const said = (missing: string, wrong: string) => ({ error: (issue: { readonly input?: unknown }) => issue.input === undefined ? missing : wrong })
const above0 = (word: string, what: string) => { const wrong = `${word} is ${what}: a number above 0`; return z.number(said(wrong, wrong)).finite(wrong).positive(wrong) }
const AT = 'at is where it burns: longitude, then latitude'

/** s: a day is more than any thing here burns. */
const MOST_BURNING_S = 86_400
const BURNING_FOR = `burningForS is how long it has burnt already, in whole seconds from 0 to ${MOST_BURNING_S}`

export const igniteSchema = z.object({
  at: z.tuple([z.number(said(AT, AT)).min(-180, AT).max(180, AT), z.number(said(AT, AT)).min(-90, AT).max(90, AT)], said('at is not stated: say where it burns, as longitude, then latitude', AT))
    .describe('Where it burns: longitude, then latitude.'),
  call: z.string(said('call is not stated: name the call the fire belongs to', 'call is the id of the call the fire belongs to')).min(1, 'call is the id of the call the fire belongs to').max(120, 'call is the id of a call, at most 120 letters')
    .describe('The id of the call the fire belongs to. The units that stand at this call fight it. One fire a call.'),
  kind: z.enum(FIRE_KINDS, { error: issue => issue.input === undefined ? `kind is not stated: say what burns, one of ${kinds}` : `there is no kind ${JSON.stringify(issue.input)}: what burns is one of ${kinds}` })
    .describe(`What burns: ${kinds}. With nothing, the call is a false alarm: the first unit there reports that nothing was found.`),
  burningForS: z.number(said(BURNING_FOR, BURNING_FOR)).int(BURNING_FOR).min(0, BURNING_FOR).max(MOST_BURNING_S, BURNING_FOR).optional()
    .describe('How long it has burnt already, unseen and unfought, when it is lit, in whole seconds. Left out: it begins now.'),
  growth: above0('growth', 'how fast the fire grows, in kW/s²').optional().describe('How fast it grows, kW/s². Left out: drawn within a fifth of its kind\'s.'),
  peakKW: above0('peakKW', 'the most heat the fire releases, in kW').optional().describe('The most heat it releases, kW. Left out: drawn within a fifth of its kind\'s.'),
  energyMJ: above0('energyMJ', 'the energy the thing holds, in MJ').optional().describe('The energy it holds, MJ. Left out: drawn within a fifth of its kind\'s.'),
  hydrantLPerMin: above0('hydrantLPerMin', 'what the hydrant at the place gives, in l/min').optional().describe('What a hydrant at the place gives, l/min. Left out: there is no hydrant.'),
}).strict()
export type Ignite = z.infer<typeof igniteSchema>

export const fireCapabilities: ReadonlyArray<SimulationCapability> = [defineSimulationCommandCapability({
  id: FIRE_IGNITE,
  title: 'Light a fire',
  description: 'A thing begins to burn at a place, for a call: a bin, a car, a room or a house; or nothing burns there, and the call is a false alarm. A fire grows by its own law, the units that stand at its call bring water to it, and it is out, or burnt out, when the law says so. The map shows of it only what a unit at the call has reported.',
  searchTerms: ['fire', 'ignite', 'burn', 'brann'],
  input: igniteSchema, output: commandResultSchema, idempotent: false, schedulable: true,
  buildCommand: raw => ({ targetObjectIds: [], payload: igniteSchema.parse(raw) }),
})]
