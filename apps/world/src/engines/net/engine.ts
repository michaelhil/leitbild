// A net: what is said among several. The net is an engine by itself and moves nothing else: it carries out `say`, and what it holds
// follows from which components are connected with it.
//
// What was said is written as a line of the net's own variables (65), beside the line of the request. A request is told only to a role
// that sees the role it came from (48), so whoever hears a speaker would have to see the desk they sit at. The net says who spoke as they
// are called on it, and no role and no agent; and its lines are told in a look at the net only.

import { type Data, type EngineCode, type Named, type Read, isIn } from '@leitbild/scenario'

/** What a component is called on the net. One that may not be read here is called by its name, which whoever connected it knew. */
const called = (read: Read, name: string): string => {
  const label = read.component(name)?.parameters.label
  return typeof label === 'string' && label.trim() !== '' ? label : name.slice(name.lastIndexOf('/') + 1) || name
}
/** Whether somebody has taken the component, or a role in it. */
const isThere = (read: Read, name: string): boolean => {
  const here = read.component(name)
  return here !== undefined && (here.taken === true || here.contains.some(inner => isThere(read, inner)))
}
const connectedWith = (read: Read): readonly string[] => read.component(read.engine)!.connected
const onIt = (read: Read): Named<Data> => {
  const all = connectedWith(read)
  return { 'on it': all.map(name => called(read, name)), there: all.filter(name => isThere(read, name)).map(name => called(read, name)) }
}
const quoted = (text: string): string => JSON.stringify(text)

export const engine: EngineCode = () => ({
  compute: (to, read) => {
    const until = read.component(read.engine)!.variables['free at']
    return { variables: { [read.engine]: { ...onIt(read), ...(typeof until === 'number' && until <= to ? { 'free at': null } : {}) } } }
  },
  carryOut: ({ with: sent, from }, read) => {
    const { parameters, variables } = read.component(read.engine)!, now = read.computedTo, words = String(sent.words ?? '').trim(), all = connectedWith(read)
    // The role itself, or what it is in: a cab speaks as its vehicle. Of several, the nearest.
    const speaker = from === undefined ? undefined : all.filter(name => isIn(from, name)).sort((a, b) => b.length - a.length)[0]
    if (speaker === undefined) return { done: false, why: 'the role it is requested from is not connected with this net', instead: 'Say it on a net your role is connected with, or have the role connected with this one.' }
    if (words === '') return { done: false, why: 'no words were sent', instead: 'Send {"words": "…"}.' }
    const by = called(read, speaker), until = variables['free at'], busy = typeof until === 'number' && until > now
    if (busy && variables.by !== by) return { done: false, why: `${quoted(String(variables.by))} is speaking until time ${until}`, instead: 'Say it again from then on.' }
    const speed = parameters['words a second'] as number, takes = speed > 0 ? words.split(/\s+/).length / speed : 0
    const free = takes > 0 ? Math.round(((busy ? until : now) + takes) * 10) / 10 : null, others = all.filter(name => name !== speaker && isThere(read, name)).map(name => quoted(called(read, name)))
    return {
      done: true, variables: { [read.engine]: { ...onIt(read), by, words, 'free at': free } }, writes: { [read.engine]: { by, words } },
      told: `Said on ${quoted(String(parameters.label))} as ${quoted(by)}. ${others.length > 0 ? `Somebody is there at: ${others.join(', ')}.` : 'Nobody else is there now.'}`,
    }
  },
})
