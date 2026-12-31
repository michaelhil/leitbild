// A view as text, for a terminal or for an AI (108): it shows what a role may see and passes requests on, through the one client.
// What is typed is a word, or the name of a component, a colon and an action, with what is sent as JSON:
//
//   /ferry: steer {"course": 90, "speed": 8}
//
// No name has a colon, so a line reads one way.

import { type Answer, type Data, type Definition, type Line, type Named, type Refused, type Seen, type SessionForm, type Spec, endsOf, timeInWords } from '@leitbild/scenario'
import { type Client, type Held, isLine, namesIn, placeOf, saidBy } from '@leitbild/view'
import { offOf } from './at-a-glance.ts'
import { dataOf, decimalsOf, inWords, lineInWords, recordedInWords, specOf, visualOf } from './visuals.ts'

export type TextView = {
  /** What is typed, and what the view says to it. */
  enter(typed: string): Promise<string>
}
const HELP = [
  'definitions [name]       what can be started and taken in', 'mine                     your sessions, and what you kept',
  'start <scenario>         start a session', 'session <name>           go into a session', 'roles                    who may take what',
  'take <role>              take a role, and look from it', 'leave                    leave the role you look from', 'look [component]         what the role sees, or one component',
  'lines                    what was written down since you last asked', '<component>: <action> [{"name": data}]   request an action',
].join('\n')
const quoted = (text: string): string => JSON.stringify(text)

/** One component as text: what it means, its data, what may be requested of it, what it contains, its lines (91, 109).
 *  `date`: the day the scenario says; `now`: the time it is. */
export const componentInText = (seen: Seen, definition: Definition | undefined, date?: string, now?: number): string => {
  const held = { ...seen, contains: [] } as Held, shows = Object.entries((visualOf(definition, 'text')?.shows ?? {}) as Named<string>).filter(([name]) => name !== 'off'), off = offOf(held, definition)
  const all = [...Object.keys(definition?.variables ?? seen.variables ?? {}), ...Object.keys(definition?.parameters ?? seen.parameters ?? {})].map(name => [name, name] as const)
  const sent = (specs: Named<Spec> = {}): string => (Object.keys(specs).length === 0 ? '' : ` {${Object.entries(specs).map(([name, spec]) => `${quoted(name)}: ${spec.unit ?? spec.sort ?? 'data'}`).join(', ')}}`)
  // A name is typed as it is: what a person calls it stands beside it, and so do the words for the data.
  const beside = (words: string | undefined): string => (words === undefined ? '' : ` (${quoted(words)})`)
  const explained = (specs: Named<Spec> = {}): string => Object.entries(specs).flatMap(([name, spec]) => (spec.label === undefined && spec.says === undefined ? []
    : [` ${quoted(name)}${beside(spec.label)}${spec.says === undefined ? '' : `: ${(endsOf(spec) ?? []).map((data, i) => `${JSON.stringify(data)}${beside(spec.says?.[i])}`).join(', ')}`}.`])).join('')
  const own = (seen['may be requested'] ?? []).map(action => `  ${seen.name}: ${action}${sent(definition?.actions?.[action]?.with)} ${beside(definition?.actions?.[action]?.label)} ${definition?.actions?.[action]?.means ?? ''}${explained(definition?.actions?.[action]?.with)}${definition?.actions?.[action]?.loses === undefined ? '' : ` Lost by it: ${definition.actions[action].loses}`}`)
  // Meanings and names were written by others: they are told as data, in marks of quotation (93).
  return [
    `${seen.name}, ${seen.of ?? 'of no definition told'}${definition === undefined ? '' : `: ${quoted(definition.means)}`}`,
    ...(off === undefined ? [] : [`  ${off}`]),
    ...(dataOf(held, 'at') === undefined ? [] : [`  at: ${inWords(placeOf(held) ?? dataOf(held, 'at'))}`]),
    ...(shows.length > 0 ? shows : all).map(([name, of]) => `  ${name}${beside(name === of ? specOf(definition, of)?.label : undefined)}: ${inWords(dataOf(held, of), specOf(definition, of)?.unit, decimalsOf(visualOf(definition, 'text'), name))}`),
    ...(seen['moved by'] === undefined ? [] : [`  moved by ${seen['moved by']}`]),
    ...(seen.engine?.stands === undefined ? [] : [`  it stands since ${timeInWords(seen.engine.stands.time, date, now)}: ${seen.engine.stands.why}`]),
    ...(Object.keys(seen.contains ?? {}).length === 0 ? [] : [`  contains: ${Object.entries(seen.contains!).map(([name, use]) => `${name} (${use?.of ?? ''})`).join(', ')}`]),
    ...(own.length === 0 ? [] : ['  you may request:', ...own.map(line => `  ${line}`)]),
  ].join('\n')
}

export const createTextView = (client: Client, begin: { readonly session?: string; readonly from?: string } = {}): TextView => {
  let session = begin.session === undefined ? undefined : client.session(begin.session), from = begin.from, told: Line | undefined
  const listed = (answer: Answer): string => (answer.done && Array.isArray(answer.seen) ? answer.seen.map(({ name, ...rest }: Named<Data>) => `${String(name)}${Object.keys(rest).length > 0 ? `  ${JSON.stringify(rest)}` : ''}`).join('\n') || 'Nothing.' : saidBy(answer))

  /** The day the scenario says, by a look at "/", which every role is answered (58); it may be set anew, so it is asked each time. */
  const dayFrom = async (role: string): Promise<Pick<SessionForm, 'releases'> & { readonly date: string | undefined } | Refused> => {
    const answer = await session!.look(role, { component: '/' })
    if (!answer.done) return answer
    const { date, releases = [] } = (answer.seen as Seen).session ?? {}
    return { date, releases }
  }

  const enter = async (typed: string): Promise<string> => {
    const [, component, action = '', json] = /^(\/[^:]*):\s*([^{]*?)\s*(\{.*\})?$/s.exec(typed.trim()) ?? [], [word = '', ...more] = typed.trim().split(' '), rest = more.join(' ')
    if (word === 'definitions') {
      const answer = await client.definitions(rest === '' ? {} : { name: rest })
      return answer.done && !Array.isArray(answer.seen) ? JSON.stringify(answer.seen, null, 1) : listed(answer)
    }
    if (word === 'mine') return listed(await client.mine())
    if (word === 'start') {
      const answer = await client.start(rest)
      if (!answer.done || answer.session === undefined) return saidBy(answer)
      session = client.session(answer.session), from = undefined, told = undefined
      return [`Session ${answer.session}.`, ...(answer.faults ?? []).map(fault => `${fault.component}: ${fault.why}`), listed(await session.roles())].join('\n')
    }
    if (word === 'session' && rest !== '') return session = client.session(rest), from = undefined, told = undefined, listed(await session.roles())
    if (word === 'help' || word === '') return HELP
    if (session === undefined) return 'You are in no session: start one, or go into one with "session" and its name.'
    if (word === 'roles') return listed(await session.roles())
    if (word === 'take') {
      const answer = await session.request(undefined, rest, 'take')
      if (answer.done) from = rest
      return saidBy(answer)
    }
    if (from === undefined) return 'You have no role: "roles" says who may take what, and "take" takes one.'
    if (word === 'leave') {
      const answer = await session.request(undefined, from, 'leave')
      if (answer.done) from = undefined
      return saidBy(answer)
    }
    if (word === 'look') {
      const answer = await session.look(from, rest === '' ? {} : { component: rest })
      if (!answer.done) return saidBy(answer)
      const day = await dayFrom(from), now = answer.time ?? 0
      if ('done' in day) return saidBy(day)
      if (rest === '') return `Time ${timeInWords(now, day.date)}. You see: ${namesIn(answer).join(', ')}`
      const seen = answer.seen as Seen, lines = (answer.written ?? []).map(line => `  ${line.n}  ${lineInWords(line, day.date, now)} (${recordedInWords(line, day.releases)})`)
      return [`Time ${timeInWords(now, day.date)}.`, componentInText(seen, seen.of === undefined ? undefined : await client.definition(seen.of), day.date, now), ...(lines.length > 0 ? ['  written down:', ...lines] : []), ...(answer.faults ?? []).map(fault => `  ${fault.component}: ${fault.why}`)].join('\n')
    }
    if (word === 'lines') {
      // The look begins with the line told last. Where that is another line now, the server had ended hard and went on from what it wrote
      // last, and numbers came again (forms 7): then every line is told again.
      const answer = await session.look(from, { since: told === undefined ? 0 : told.n - 1 }), first = answer.done ? answer.written?.[0] : undefined, goesOn = told !== undefined && first !== undefined && isLine(first, told)
      if (!answer.done) return saidBy(answer)
      const day = await dayFrom(from)
      if ('done' in day) return saidBy(day)
      if (told !== undefined && !goesOn) { told = undefined; return `The session went on from an earlier time. Its lines again:\n${await enter('lines')}` }
      const lines = (answer.written ?? []).slice(told === undefined ? 0 : 1)
      told = lines.at(-1) ?? told
      return lines.map(line => `${line.n}  ${timeInWords(line.time, day.date, answer.time)}  ${line.undone === undefined ? '' : 'undone  '}${lineInWords(line, day.date, answer.time)} (${recordedInWords(line, day.releases)})`).join('\n') || 'Nothing since.'
    }
    if (component === undefined || action === '') return `Not understood: ${quoted(typed)}.\n${HELP}`
    let sent: Named<Data> | undefined
    try { sent = json === undefined ? undefined : JSON.parse(json) } catch { return `What is sent is not JSON: ${json}` }
    const answer = await session.request(from, component, action, sent)
    return answer.done && answer.tells !== undefined ? `${saidBy(answer)} ${JSON.stringify(answer.tells)}` : saidBy(answer)
  }
  return { enter }
}
