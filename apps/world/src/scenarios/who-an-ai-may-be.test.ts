// What an AI may be in the prepared scenarios, worked out from the definitions laid over each other, with no session: in which of them it may
// act on a plant or a grid, where the shared desk is open to it, that the assistant's place only looks, asks and proposes, and that no AI may say
// yes to a step. The names stand here, so that a scenario that is added or opened to an AI is noticed.

import { expect, test } from 'bun:test'
import { type Definition, type RoleForm, type Use, definitionOver, fullName, isIn, scenarioOf } from '@leitbild/scenario'
import { people, SCENARIOS } from './test/run-through.ts'

/** A component of a scenario as it is there: the scenario's words over those of its definition. `ofs`: its definition and all that one is of. */
type Here = { readonly name: string; readonly ofs: readonly string[]; readonly says: Definition }
const wholes = new Map<string, Definition>()
const whole = (name: string): Definition => {
  const found = wholes.get(name), own = people.get(name)
  if (found !== undefined) return found
  if (own === undefined) throw new Error(`there is no definition ${name}`)
  const made = own.of === undefined ? own : definitionOver(whole(own.of), own)
  wholes.set(name, made)
  return made
}
const ofsOf = (name: string): readonly string[] => { const of = people.get(name)?.of; return [name, ...(of === undefined ? [] : ofsOf(of))] }
const laid = (of: string, { role, engine, contains }: Use): Definition =>
  definitionOver(whole(of), { form: 'definition/1', name: of, means: '', ...(role && { role }), ...(engine && { engine }), ...(contains && { contains }) })
const allIn = (one: Definition, at = ''): readonly Here[] => Object.entries(one.contains ?? {}).flatMap(([part, use]) => {
  if (use === null) return []
  const name = `${at}/${part}`
  if (use.of === undefined) throw new Error(`${name} says no "of"`)
  const says = laid(use.of, use)
  return [{ name, ofs: ofsOf(use.of), says }, ...allIn(says, name)]
})
const every = new Map(SCENARIOS.map(name => [name, allIn(whole(name))] as const))

const LISTS = ['sees', 'requests', 'changes'] as const
/** A place that names one action or parameter counts as the whole component: who may one thing of a plant acts on it. */
const placesOf = ({ name, says }: Here, list: (typeof LISTS)[number]): readonly string[] => (says.role?.[list] ?? []).map(place => fullName(scenarioOf(name) ?? '/', place)!.split('.')[0]!)
/** For nobody by its words is for whoever started, and that may be an AI. */
const isForAI = ({ for: whom }: RoleForm): boolean => !whom?.length || whom.some(who => who === 'ai' || who === 'whoever started' || who.startsWith('ai '))
const rolesForAI = (all: readonly Here[]): readonly Here[] => all.filter(({ says: { role } }) => role !== undefined && isForAI(role))

const PLANTS_AND_GRIDS = ['plant', 'lead-plant', 'grid']
/** What the engines of plants and grids move, with those engines and all that is in them. The studies of a grid only tell. */
const heldIn = (all: readonly Here[]): readonly Here[] => {
  const engines = all.filter(({ says: { engine } }) => PLANTS_AND_GRIDS.includes(engine?.code ?? ''))
  return all.filter(one => !one.ofs.includes('grid/studies') && engines.some(({ name, says }) =>
    isIn(one.name, name) || (isIn(one.name, scenarioOf(name) ?? '/') && says.engine!.moves!.some(moved => one.ofs.includes(moved)))))
}
/** The roles for an AI from which one of those may be requested of or changed. */
const actsIn = (all: readonly Here[]): readonly string[] => {
  const held = heldIn(all)
  return rolesForAI(all).filter(role => [...placesOf(role, 'requests'), ...placesOf(role, 'changes')].some(place => held.some(({ name }) => isIn(name, place)))).map(({ name }) => name)
}
const SAYS_SO = 'An AI may run this plant by itself'

test('an AI may act on a plant or a grid in three scenarios and no other, at their desk, and what they are about says so', () => {
  expect([...every].filter(([, all]) => heldIn(all).length > 0).map(([name]) => name)).toEqual([
    'engineering-grid', 'engineering-thermal', 'halden-cold-leg-recirculation', 'halden-normal-operation', 'halden-offsite-power-restoration', 'lfr-01', 'lfr-01-start-up-again',
    'lfr-01-steam-in-the-gas', 'lfr-01-third-day', 'lfr-01-which-reading-is-right', 'nordic-frequency-event', 'nordland-corridor-security', 'nuclear-maintenance-planning', 'outage-plan-from-a-draft'])
  const acts = [...every].flatMap(([name, all]) => { const roles = actsIn(all); return roles.length === 0 ? [] : [[name, roles]] })
  expect(acts).toEqual([['lfr-01', ['/desk']], ['lfr-01-steam-in-the-gas', ['/desk']], ['lfr-01-third-day', ['/desk']]])
  expect(SCENARIOS.filter(name => people.get(name)!.means.includes(SAYS_SO))).toEqual(acts.map(([name]) => name as string))
})

test('the shared desk is for persons, and is open to an AI only in the scenarios that say so', async () => {
  expect(whole('people/desk').role!.for).toEqual(['person'])
  const open = [...every].flatMap(([name, all]) => rolesForAI(all).filter(({ ofs }) => ofs.includes('people/desk')).map(role => [name, role.name]))
  expect(open).toEqual([
    ['halden-quarry', '/desk'], ['lfr-01', '/desk'], ['lfr-01-steam-in-the-gas', '/desk'], ['lfr-01-third-day', '/desk'], ['norway-situation-monitor', '/desk'],
    ['nuclear-maintenance-planning', '/ai-desk'], ['outage-plan-from-a-draft', '/ai-desk'], ['two-trains-one-track', '/desk']])
  // A desk that says only whom it is for has the rest from its definition.
  expect(every.get('halden-quarry')!.find(({ name }) => name === '/desk')!.says.role).toEqual({ for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] })
  // One that is written beside its view, and not here.
  const drive = await Bun.file(new URL('../views/3d/definitions/halden-drive.json', import.meta.url)).json() as Definition
  expect(drive.contains!.desk).toMatchObject({ of: 'people/desk', role: { for: ['person', 'ai'] } })
})

test('the assistant looks as the desk does and never at what is to come, asks nothing but the studies of a grid and the box of the proposals, and changes nothing', () => {
  const places = [...every].flatMap(([scenario, all]) => all.filter(({ ofs }) => ofs.includes('people/assistant')).map(role => ({ scenario, all, role })))
  expect(places.map(({ scenario, role }) => [scenario, role.name])).toEqual([
    ['halden-cold-leg-recirculation', '/assistant'], ['halden-normal-operation', '/assistant'], ['halden-offsite-power-restoration', '/assistant'], ['nordland-corridor-security', '/assistant']])
  for (const { scenario, all, role } of places) {
    const { for: whom, 'when left': left, 'at most': most } = role.says.role!, sees = placesOf(role, 'sees'), at = (place: string) => all.find(({ name }) => name === place)
    expect({ scenario, whom, left, most }).toEqual({ scenario, whom: ['ai'], left: { it: 'let go', after: 30 }, most: undefined })
    expect({ scenario, changes: placesOf(role, 'changes'), asks: placesOf(role, 'requests').filter(place => !['grid/studies', 'people/proposals/box'].some(of => at(place)?.ofs.includes(of))) }).toEqual({ scenario, changes: [], asks: [] })
    // Every place is there, is one the desk sees, and holds no moment, no step to come and no desk. Of the moments it is their card at most: that tells what came.
    const desk = placesOf(at('/desk')!, 'sees'), hidden = all.filter(({ ofs }) => ['people/desk', 'tools/moments', 'tools/moment', 'tools/guide', 'tools/guide/step'].some(of => ofs.includes(of)))
    expect(sees.length).toBeGreaterThan(0)
    expect({ scenario, wrong: sees.filter(place => at(place) === undefined || !desk.some(one => isIn(place, one)) || hidden.some(({ name }) => isIn(name, place) || (name === '/moments' && isIn(place, name) && !at(place)?.ofs.includes('tools/moments/card')))) }).toEqual({ scenario, wrong: [] })
  }
})

/** Whether every place is in one of `places`. */
const within = (some: readonly string[], places: readonly string[]): boolean => some.every(one => places.some(place => isIn(one, place)))
test('a step that an AI proposes waits for a person: no AI may say yes, or change what holds it; and a yes brings about nothing that whoever says it may not request', () => {
  const found: string[] = []
  for (const [scenario, all] of every) for (const proposals of all.filter(({ ofs }) => ofs.includes('people/proposals'))) {
    found.push(scenario)
    const box = `${proposals.name}/box`, cards = `${proposals.name}/cards`
    // It stands in the scenario itself, which names its role.
    const hand = all.find(({ name }) => name === fullName('/', whole(scenario).contains![proposals.name.slice(1)]!.parameters!.role as string))!
    expect({ scenario, of: hand.ofs[0], for: hand.says.role!.for, changes: placesOf(hand, 'changes') }).toEqual({ scenario, of: 'people/hand', for: ['engine'], changes: [] })
    // It has something to do, each place is there, and what it sees is what it needs for that.
    const does = placesOf(hand, 'requests'), sees = placesOf(hand, 'sees')
    expect({ scenario, none: does.length === 0, gone: does.filter(place => !all.some(({ name }) => name === place)), more: sees.filter(place => !does.includes(place)) }).toEqual({ scenario, none: false, gone: [], more: [] })
    // Not the cards, the hand or the place of a role: no step is a yes, and none gives anybody a role.
    expect({ scenario, wrong: does.filter(place => all.some(({ name, says }) => (says.role !== undefined || isIn(name, proposals.name)) && isIn(name, place))) }).toEqual({ scenario, wrong: [] })
    const roles = all.filter(({ says }) => says.role !== undefined), may = (list: 'requests' | 'changes', what: string) => (one: Here): boolean => placesOf(one, list).some(place => isIn(what, place))
    const sayYes = roles.filter(may('requests', cards))
    expect(sayYes.length).toBeGreaterThan(0)
    expect({ scenario, ai: rolesForAI(roles).filter(one => may('requests', cards)(one) || [cards, hand.name].some(what => may('changes', what)(one))).map(({ name }) => name) }).toEqual({ scenario, ai: [] })
    expect({ scenario, less: sayYes.filter(one => !within(does, placesOf(one, 'requests')) || !within(sees, placesOf(one, 'sees'))).map(({ name }) => name) }).toEqual({ scenario, less: [] })
    // Whoever proposes names the component, and may name only what it sees.
    const propose = roles.filter(may('requests', box))
    expect({ scenario, blind: propose.filter(one => !within([...does, cards], placesOf(one, 'sees'))).map(({ name }) => name) }).toEqual({ scenario, blind: [] })
    expect(rolesForAI(propose).map(({ name }) => name)).toEqual(['/assistant'])
  }
  expect(found).toEqual(['halden-offsite-power-restoration', 'nordland-corridor-security'])
})

test('a grid itself has no action: what is asked of it and changes nothing is asked of its studies', () => {
  for (const grid of ['grid/norway', 'grid/halden']) expect({ grid, actions: Object.keys(whole(grid).actions ?? {}), studies: whole(grid).contains!.studies }).toEqual({ grid, actions: [], studies: { of: 'grid/studies' } })
  expect(Object.keys(whole('grid/studies').actions!)).toEqual(['screen outages', 'try remedies', 'leaves out'])
})
