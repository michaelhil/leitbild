// The panel of one component by itself: what it looks at, and what of that its panel is given.
import { type Answer, type Data, type Named, scenarioOf } from '@leitbild/scenario'
import { type Client, type Held, type Watch } from '@leitbild/view'
import type { Showing, Sort } from '../alone.ts'
import type { Reach } from '../panel.ts'
import { type Panel, linesOf, namedBy, panelIn, roleFor } from '../scenario/shown.ts'
import { visualOf } from '../visuals.ts'

export const ONE_PANEL: Sort = {
  learns: true,
  // A panel reads what is around its component: the alarms of a unit what they are about. Where the role sees less, all it sees. And it reads what
  // its definition names, wherever that lies, with what is around it: a display and a procedure lie on a shelf, and the plant they are about does not.
  of: (held, definition, role) => {
    const visual = visualOf(definition, 'panel'), around = (name: string): string => scenarioOf(name) ?? '/'
    if (visual === undefined) return `${held.name} has no panel`
    return { places: [around(held.name), undefined], also: namedBy(held, visual).map(name => [around(name), name]), blind: `The role ${role} sees nothing` }
  },
}

/** The panel, or why it does not stand. A panel that stands once for all of its sort, as the alarms of four units do, stands here for this one. */
export const panelAlone = ({ held, definition, all, definitions, watches }: Showing): { readonly panel: Panel; readonly all: ReadonlyMap<string, Held> } | string => {
  const panel = panelIn(held, all, definitions, watches)
  if (held === undefined || panel === undefined) return `The panel of ${held?.name} stands only for a role that may request ${String(visualOf(definition, 'panel')?.action)}.`
  const { code, opens } = panel.visual
  const isAnother = (each: Held): boolean => { const visual = visualOf(definitions.get(each.of ?? ''), 'panel'); return each.name !== held.name && visual?.code === code && visual?.opens === 'once' }
  return { panel, all: opens === 'once' ? new Map([...all].filter(([, each]) => !isAnother(each))) : all }
}
/** What the panel reaches the session through: the one role the address says, which mostly only sees. `isScreen`: it stands on a screen of another
 *  site, which was told that nobody can work it: then nothing is offered and nothing is sent, whatever the role may. */
export const reachAlone = (client: Client, session: string, { watches, definitions, time, date, old }: Showing, all: ReadonlyMap<string, Held>, isScreen = false): Reach => {
  const its = client.session(session), from = (component: string, action: string): string | undefined => isScreen ? undefined : roleFor(watches as readonly Watch[], component, action)
  const asks = async (component: string, action: string, sent: Named<Data> | undefined, more: { readonly tried?: true } = {}): Promise<Answer> => {
    const role = from(component, action)
    return role === undefined ? { done: false, because: 'role', why: isScreen ? 'Nobody can work a panel on a screen.' : `This role may not request ${action} of ${component}.`, instead: 'Open the session in a role that may.' } : its.request(role, component, action, sent, more)
  }
  return {
    all, definitions, time, lines: linesOf(watches), date, broken: old ? 'the way to the server is lost' : undefined,
    may: (component, action) => from(component, action) !== undefined,
    request: (component, action, sent) => asks(component, action, sent), tries: (component, action, sent) => asks(component, action, sent, { tried: true }),
    hold: (component, action, sent, told = () => undefined) => its.hold(from(component, action) ?? '', component, action, sent, told),
    looksAt: (component, since) => its.look(watches.find(({ components }) => components.has(component))?.from ?? '', { component, ...(since === undefined ? {} : { since }) }),
    // There is no card here, and what is opened in the panel the page keeps (PanelAlone.svelte).
    choose: () => undefined, isOpened: () => false, opens: () => undefined,
  }
}
