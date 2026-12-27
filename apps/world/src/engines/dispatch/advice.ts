// What a call could be sent, by today's law: the smallest set of free units that serves it, and the units proposed for its kind. It
// only tells. Where the needs of calls are hidden it tells nothing that would say them.
import type { Data, Refusal } from '@leitbild/scenario'
import { proposePackage, recommend } from '../../plugins/fieldwork/recommend.ts'
import { openViewer } from '../../plugins/fieldwork/viewer.ts'
import type { Eta } from '../../plugins/fieldwork/recommendation-schema.ts'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import { no, refusedBy } from './orders.ts'
import { idOf, type Run } from './run.ts'

type Offered = { readonly unitId: string; readonly label: string; readonly eta: Eta }
const offered = (units: readonly Offered[]): Data => units.map(({ unitId, label, eta }) => ({ name: unitId, label, ...(eta.kind === 'unavailable' ? { why: eta.reason } : { seconds: Math.round(eta.seconds), distance: Math.round(eta.distanceM) }) }))

export const suggested = async (run: Run, call: string, action: string, routing: RoutingAdapter): Promise<{ readonly tells: Data; readonly told: string } | Refusal> => {
  const { law } = run, { config } = law.catalog, asked = { state: law, viewer: openViewer, taskId: idOf(run, call), routing }
  try {
    if (action === 'propose') {
      const { units, refusal, type } = await proposePackage(asked)
      return { tells: { units: offered(units), kind: type.label, why: refusal }, told: refusal ?? `For "${type.label}": ${units.map(unit => unit.label).join(', ')}.` }
    }
    if (config.needsHidden === true) return no('In this scenario the desk finds out for itself what a call needs.', 'Ask the questions of the call, or give it a kind and request "propose".')
    if (config.scriptedAdvice === true) return no('In this scenario the advice of a call is written: it comes under "advice".')
    const { proposal, alternatives, whyNot } = await recommend(asked)
    return {
      tells: {
        units: offered(proposal?.units ?? []), covered: proposal?.covers.covered ?? null, needed: proposal?.covers.needed ?? null, 'still needed': proposal?.remainder ?? [],
        instead: alternatives.map(({ need, units }) => ({ need: need.label, units: offered(units) })), not: whyNot.map(({ unitId, label, reasons }) => ({ name: unitId, label, why: reasons.join('; ') })),
      },
      told: proposal === null ? 'Nothing is to be sent: what it needs is on its way, or no unit is free that could help.' : `Send ${proposal.units.map(unit => unit.label).join(', ')}: that covers ${proposal.covers.covered} of ${proposal.covers.needed}.`,
    }
  } catch (fault) { return refusedBy((fault as Error).message) }
}
