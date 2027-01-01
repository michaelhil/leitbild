// What only the whole copy can tell to be wrong. A start, a keep and every change check the same, with the same words (71).

import { type Copy, type InCopy, type Wrong } from './copy.ts'
import { type Named, once, same, saidOf } from './data.ts'
import { type FileForm, inList } from './form.ts'
import { isInOneOf, scenarioOf, withNoVariable } from './names.ts'
import { from, linkedTo, moves, nearIn, through } from './near.ts'
import { type Rights, namesIn, places } from './rights.ts'
import { sortOf } from './spec.ts'

/** Why a full name leads nowhere (11): no component is there, or it has no such variable, but those that `has` says. */
export const nameNowhere = (copy: Copy, to: string): { readonly component: string; readonly why: string; readonly less: string; readonly has?: string } | undefined => {
  const [component, variable] = to.split('.') as [string, string | undefined], there = copy.get(component)
  if (there === undefined) return { component, why: `names ${component}, and no component is there`, less: 'names a component that is not there' }
  if (variable === undefined || variable === 'at' || saidOf(there.definition.variables, variable) !== undefined) return undefined
  return { component, why: `names ${to}, and ${there.of} has no variable "${variable}"`, less: 'names a variable that is not there',
    has: Object.keys(there.definition.variables ?? {}).join(', ') || 'none' }
}
const namesNowhere = (copy: Copy, here: InCopy): Wrong[] => namesIn(here.definition.parameters, here.parameters, scenarioOf(here.name) ?? '/').flatMap(({ under, to }) => {
  const not = nameNowhere(copy, to), its = `its parameter "${under}"`
  return not === undefined ? [] : [{ component: here.name, to: not.component, why: `${its} ${not.why}`, less: `${its} ${not.less}` }]
})
/** What leads nowhere now: links, connections and places, which a session may have, and names, which it has where a component was taken out. */
export const leadsNowhere = once((copy: Copy): readonly Wrong[] => [...copy.all()].flatMap((here): Wrong[] => {
  const nothingAt = (name: string, why: string, less: string): Wrong[] => { const to = from(here, name); return copy.has(to ?? '') ? []
    : [{ component: here.name, to: to ?? '/', why, less }] }
  return [
    ...(here.link ? nothingAt(here.link.to, `its link leads to ${here.link.to}, and no component is there`, 'its link leads nowhere') : []),
    ...here.connected.flatMap(name =>
      nothingAt(name, `it is connected with ${name}, and no component is there`, 'it is connected with a component that is not there')),
    ...(['sees', 'requests', 'changes'] as const).flatMap(list => (here.role?.[list] ?? []).flatMap(place => {
      const to = from(here, place), [component = '', one] = (to ?? '').split('.'), there = copy.get(component), its = `"${place}" in its list "${list}"`
      if (there === undefined) return [{ component: here.name, to: component || '/', why: `${its} names a place with nothing there`, less: `a place in its list "${list}" has nothing there` }]
      const has = list === 'requests' ? there.definition.actions : there.definition.parameters
      return one === undefined || saidOf(has as Named<unknown> | undefined, one) !== undefined ? []
        : [{ component: here.name, to: component, why: `${its} names no ${list === 'requests' ? 'action' : 'parameter'} of ${there.of}`, less: `a place in its list "${list}" names what is not there` }]
    })),
    ...namesNowhere(copy, here),
  ]
}), copy => copy.shape)

const linkWrong = (copy: Copy, here: InCopy): string | undefined => {
  if (here.engine !== undefined) return 'an engine is not linked'
  if (here.role !== undefined) return 'a role is not linked'
  for (let around = scenarioOf(here.name); around !== undefined; around = scenarioOf(around)) {
    const scenario = copy.get(around)
    if (scenario?.engine !== undefined && moves(scenario, here))
      return `it is in the engine ${around}, which moves it: such a component is not linked`
  }
  const met: string[] = []
  for (let at: InCopy | undefined = here; at?.link !== undefined; at = linkedTo(copy, at)) {
    if (met.includes(at.name)) return `its link leads in a circle: ${met.join(', ')}`
    met.push(at.name)
  }
  const there = linkedTo(copy, here), as = here.link!.as, own = here.definition
  if (there === undefined) return undefined
  for (const [name, other] of Object.entries(as ?? {})) {
    const list = saidOf(own.variables, name) !== undefined ? 'variables' : saidOf(own.actions, name) !== undefined ? 'actions' : undefined
    if (list === undefined) return `its link says "${name}", and it has no such variable or action of its own`
    if (saidOf(there.definition[list] as Named<unknown> | undefined, other) === undefined)
      return `its link leads "${name}" to "${other}", and ${there.name} has none of that name among its ${list}`
  }
  let passes = 0
  for (const list of ['variables', 'actions'] as const) for (const name of Object.keys(own[list] ?? {})) {
    const other = as === undefined ? name : saidOf(as, name), a = saidOf(own.variables, name), b = other === undefined ? undefined
      : saidOf(there.definition.variables, other)
    if (other === undefined || saidOf(there.definition[list] as Named<unknown> | undefined, other) === undefined) continue
    passes += 1
    if (list === 'variables' && a && b && String(sortOf(a)) !== String(sortOf(b)))
      return `its link leads "${name}" to "${other}", which is of another sort`
  }
  return passes === 0 ? `its link passes nothing: it and ${there.name} have no name in common, and "as" says none` : undefined
}
/** One file has one checksum, wherever an engine and a visual name it (112). One in the folder of a list is named by the list alone. */
const filesWrong = (copy: Copy): Wrong[] => {
  const read = new Map<string, FileForm & { readonly by: string }>(), wrong: Wrong[] = [], met = new Set<object>()
  const engines = nearIn(copy).engines.map(name => copy.get(name)!)
  for (const { name, of, engine } of engines) for (const one of engine!.files) {
    const other = read.get(one.file)
    if (other === undefined || other.checksum === one.checksum) read.set(one.file, { ...one, by: of })
    else wrong.push({ component: name, why: `its file ${one.file} has the checksum ${one.checksum}, and for ${other.by} it has ${other.checksum}` })
  }
  const lists = [...read.values()].filter(one => one.list), byItself = (component: string, file: string): void => {
    for (const list of lists) if (inList(list, file) !== undefined)
      wrong.push({ component, why: `it names the file ${file} by itself, and that lies in the folder of the list ${list.file}, which ${list.by} reads` })
  }
  for (const engine of lists.length > 0 ? engines : []) for (const { file } of engine.engine!.files) byItself(engine.name, file)
  if (read.size > 0) for (const here of copy.all()) {
    if (met.has(here.definition)) continue
    met.add(here.definition)
    for (const visual of Object.values(here.definition.visuals ?? {})) {
      if (typeof visual.file !== 'string') continue
      const other = read.get(visual.file)
      byItself(here.name, visual.file)
      if (other !== undefined && other.checksum !== visual.checksum)
        wrong.push({ component: here.name, why: `its visual names the file ${visual.file} with the checksum ${visual.checksum as string}, and the engine ${other.by} reads it with ${other.checksum}` })
    }
  }
  return wrong
}
/** The names in the parameters of these components that lead nowhere (11). It is looked at once the engines have computed what a start
 *  or a change brought: they may take in what is named. One that leads into an engine that stands is told, and refuses nothing (37). */
export const namesWrongIn = (copy: Copy, names: Iterable<string>): Wrong[] => [...names].flatMap(name => {
  const here = copy.get(name)
  return here === undefined ? [] : namesNowhere(copy, here).filter(one => {
    for (let at = scenarioOf(one.to!); at !== undefined; at = scenarioOf(at)) if (copy.get(at)?.engine?.stands !== undefined) return copy.has(one.to!)
    return true
  })
})
/** What does not start, is not kept and is refused, but for names in parameters. `names`: the components that are new or changed. */
export const wrongIn = (copy: Copy, names: Iterable<string>): Wrong[] => {
  const near = nearIn(copy), wrong: Wrong[] = [...near.twice, ...filesWrong(copy)]
  for (const name of near.linked) { const why = linkWrong(copy, copy.get(name)!); if (why !== undefined) wrong.push({ component: name, why }) }
  for (const name of names) {
    const here = copy.get(name)
    if (here === undefined) continue
    const isSeen = isInOneOf(places(here, 'sees'))
    for (const list of ['requests', 'changes'] as const) for (const place of here.role?.[list] ?? []) {
      const to = from(here, place)
      if (to === undefined) wrong.push({ component: name, why: `"${place}" in its list "${list}" leads above "/"` })
      else if (!isSeen(withNoVariable(to))) wrong.push({ component: name, why: `"${place}" is in its list "${list}" and is not seen from it` })
    }
  }
  return wrong
}

/** What a change gives that the requesting role has not (50, 51): a link, a connection, a name in a parameter, a place of a role. It is
 *  held to the name, whether or not a component is there. `was`: what the component said before, which is not given now. */
export const tooMuch = (copy: Copy, rights: Rights, here: InCopy, was?: InCopy): Wrong | undefined => {
  const over = (to: string, what: string): Wrong =>
    ({ component: here.name, because: 'role', why: `The role ${rights.role} may not ${what} ${to}: no request gives more than the role has.` })
  if (here.link !== undefined && here.link !== was?.link) {
    const to = from(here, here.link.to), as = here.link.as, actions = Object.keys(here.definition.actions ?? {}).filter(name =>
      as === undefined || saidOf(as, name) !== undefined)
    if (to === undefined || !rights.sees(to)) return over(to ?? here.link.to, 'see')
    const not = actions.map(name => [name, as === undefined ? name : saidOf(as, name)!] as const).find(([name, there]) =>
      (!copy.has(to) || through(copy, here, 'actions', name) !== undefined) && !rights.requests(to, there))
    if (not !== undefined) return over(to, `request ${not[1]} of`)
  }
  const wasConnected = new Set(was?.connected)
  for (const name of here.connected) if (!wasConnected.has(name)) {
    const to = from(here, name)
    if (to === undefined || !rights.sees(to)) return over(to ?? name, 'see')
  }
  if (here.parameters !== was?.parameters) {
    const before = new Set(was === undefined ? [] : namesIn(was.definition.parameters, was.parameters, scenarioOf(was.name) ?? '/').map(one => one.to))
    for (const { to } of namesIn(here.definition.parameters, here.parameters, scenarioOf(here.name) ?? '/'))
      if (!before.has(to) && !rights.sees(withNoVariable(to))) return over(withNoVariable(to), 'see')
  }
  if (here.role !== undefined && here.role !== was?.role) {
    // A change of who may take it gives those agents everything the role has.
    const anew = was?.role === undefined || was.name !== here.name || !same(was.role.for, here.role.for)
    for (const list of ['sees', 'requests', 'changes'] as const) { const had = new Set(was?.role?.[list]); for (const place of here.role[list]) {
      const to = from(here, place)
      if ((anew || !had.has(place)) && (to === undefined || !rights[list](withNoVariable(to), to.split('.')[1])))
        return over(to ?? place, list === 'sees' ? 'see' : list === 'requests' ? 'request all this of' : 'change')
    } }
  }
  return undefined
}
