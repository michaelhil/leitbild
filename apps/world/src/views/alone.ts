// A view by itself, as an address says it: a session, a role that is taken to see it, and the component it is opened at. It fills its frame,
// with nothing around it. What each such view needs is told here once: it looks, and says what to show or why nothing is shown. No page in it.
import type { Definition, Refused } from '@leitbild/scenario'
import { AWAY, type Client, type Held, type Screen, type Watch, asSentence, ofThisProgram, untilAnswered } from '@leitbild/view'

export type At = { readonly session: string | undefined; readonly component: string | undefined; readonly role: string | undefined }
/** Where to look beside the component itself: the first of these that the role sees, and undefined for all it sees. `blind`: why nothing is shown where it sees none. */
export type Looks = { readonly places: readonly (string | undefined)[]; readonly blind: string }
/** What a view shows. */
export type Sort = {
  /** Of the component it is opened at: where to look, or why it is not shown. Left out: it is opened with none, and shows all the role sees. */
  readonly of?: (held: Held, definition: Definition | undefined, role: string) => Looks | string
  /** Whether it reads the definitions of all it sees, as for their labels. */
  readonly learns: boolean
}
export type Showing = {
  /** The component it is opened at, where the address says one. */
  readonly held: Held | undefined; readonly definition: Definition | undefined
  readonly watches: readonly Watch[]; readonly all: ReadonlyMap<string, Held>; readonly definitions: ReadonlyMap<string, Definition>; readonly time: number
  /** The way to the server is lost, and what is shown is what was last told. */
  readonly old: boolean
}
/** `why`: it is not shown, in one sentence; `ended`: it was, and is not any more; `away`: the server is not there, and it is tried again. */
export type Alone = { readonly why: string; readonly ended: boolean; readonly away?: true } | Showing

/** Tells what to show, now and each time it is otherwise, until it is closed. */
export const openAlone = (client: Client, { session, component, role }: At, { of, learns }: Sort, told: (now: Alone) => void, wait: (seconds: number) => Promise<void> = ofThisProgram.wait): { close(): void } => {
  const watches: Watch[] = [], asked = new Map<string, Promise<void>>(), definitions = new Map<string, Definition>()
  let closed = false, begun = false
  const close = (): void => { closed = true; for (const each of watches) each.close() }
  const ends = (why: string): void => { if (closed) return; close(); told({ why: asSentence(why), ended: begun }) }
  const seen = (): Map<string, Held> => new Map(watches.flatMap(({ components }) => [...components]))
  const learn = (name: string | undefined): Promise<void> | undefined => {
    if (name === undefined) return undefined
    const has = asked.get(name) ?? client.definition(name).then(definition => { if (definition === undefined) asked.delete(name); else definitions.set(name, definition) })
    asked.set(name, has)
    return has
  }
  const learnAll = (): Promise<unknown> => Promise.all([...new Set([...seen().values()].map(held => held.of))].filter(name => name !== undefined && !definitions.has(name)).map(learn))
  const tell = (): void => {
    if (closed || !begun) return
    const over = watches.find(({ is }) => is === 'over'), all = seen(), held = component === undefined ? undefined : all.get(component)
    if (over !== undefined || (component !== undefined && held === undefined)) return ends(over?.why ?? `${component} is not there any more`)
    told({ held, definition: definitions.get(held?.of ?? ''), watches, all, definitions, time: Math.max(...watches.map(({ time }) => time)), old: watches.some(({ is }) => is === 'broken') })
    // What came has a definition that is not read yet: it is told again with it.
    if (learns && [...all.values()].some(each => each.of !== undefined && !asked.has(each.of))) void learnAll().then(tell)
  }
  /** Undefined: it is shown, or was told why not. A refusal: the server was away, and all of this is to be done again. */
  const tryToBegin = async (): Promise<Refused | undefined> => {
    if (session === undefined || role === undefined || (of !== undefined && component === undefined)) return void ends(`The address of this view says a session${of === undefined ? '' : ', a component'} and a role`)
    const its = client.session(session), took = await its.request(undefined, role, 'take')
    let away: Refused | undefined
    const stops = (why: string): Refused | undefined => { if (away === undefined) ends(why); return away }
    if (!took.done) { if (took.because === 'server') away = took; return stops(took.why) }
    /** Looks at one component, or at all, or says why the role may not. */
    const watch = async (name: string | undefined): Promise<string | undefined> => {
      const one = await its.watch(role, tell, name)
      if ('done' in one) { if (one.because === 'server') away = one; return one.why }
      if (closed || one.is === 'over') { one.close(); return one.why ?? 'It was closed' }
      watches.push(one)
      return undefined
    }
    let looks: Looks = { places: [undefined], blind: `The role ${role} sees nothing` }
    if (of !== undefined) {
      const unseen = await watch(component)
      if (unseen !== undefined) return stops(unseen)
      const held = seen().get(component!)
      await learn(held?.of)
      const found = held === undefined ? `${component} is not there` : of(held, definitions.get(held.of ?? ''), role)
      if (typeof found === 'string') return stops(found)
      looks = found
    }
    let sees = false
    for (const place of looks.places) if (!sees) sees = await watch(place) === undefined
    if (!sees) return stops(looks.blind)
    if (component !== undefined && !seen().has(component)) return stops(`The role ${role} does not see ${component}`)
    if (learns) await learnAll()
    begun = true
    tell()
    return undefined
  }
  void untilAnswered(async () => {
    for (const each of watches.splice(0)) each.close()
    return await tryToBegin() ?? { done: true }
  }, { wait, isOver: () => closed, away: is => { if (is) told({ why: AWAY, ended: false, away: true }) } })
  return { close }
}

/** Says to the screen it stands on how a view is. `drawn`: what is to be shown stands there. */
export const saysHow = (screen: Screen | undefined, now: Alone | undefined, drawn: boolean): void => {
  if (now === undefined) return
  if ('why' in now && now.away) screen?.says('waiting')
  else if ('why' in now) screen?.says(now.ended ? 'ended' : 'refused', now.why)
  else if (now.old) screen?.says('waiting')
  else if (drawn) screen?.says('live')
}
