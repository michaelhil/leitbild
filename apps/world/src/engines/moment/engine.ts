// Moments: what happens at a stated time. A moment is a component: it says a time, a component, an action and what is sent, and
// its engine requests that from its role when the time has come, once. What a moment tells stands on the card from then on: the
// moment itself is hidden from whoever takes part. The names in it are of the sort `name`.

import type { Data, EngineCode, EngineRequest, Named } from '@leitbild/scenario'
import { NO_ROLE, fromRole, halfSaid, requestIn, roleOf } from './requesting.ts'

export const engine: EngineCode = () => ({
  compute: (to, read) => {
    const role = roleOf(read), variables: { [name: string]: Named<Data> } = {}, requests: EngineRequest[] = []
    if (role === undefined) return NO_ROLE
    const card = `${read.engine}/card`, all = read.moves.filter(name => name !== card).map(name => ({ name, ...read.component(name)! })), before = all.filter(one => one.variables['came at'] === undefined)
    // Asked at once after a change, it refuses a moment that could never come as it is written (36).
    if (to === read.computedTo) for (const { name, parameters: said } of before) {
      const why = said.time === undefined ? 'it says no time'
        : (said.time as number) < to ? `its time is ${said.time}, and it is ${to} now`
        : halfSaid(said) ?? (said.component === undefined && said.say === undefined ? 'nothing happens in it' : undefined)
      if (why !== undefined) return { done: false, why: `the moment ${name} cannot come: ${why}`, instead: 'Say a time that is still to come, and a component with an action, or a text under "say".' }
    }
    // Whether what a moment requested was done, it is told when it next computes.
    const answers = read.requested.filter(one => one.from === role)
    for (const { name, parameters } of all.filter(one => one.variables['came at'] !== undefined && one.variables.done === undefined)) {
      const sent = requestIn(parameters, role)
      const at = answers.findIndex(one => one.component === sent?.component && one.action === sent.action && JSON.stringify(one.with) === JSON.stringify(sent.with))
      if (at >= 0) variables[name] = { done: answers.splice(at, 1)[0]!.done }
    }
    const due = before.filter(one => (one.parameters.time as number) <= to)
    for (const { name, parameters } of due.sort((a, b) => (a.parameters.time as number) - (b.parameters.time as number) || (a.name < b.name ? -1 : 1))) {
      variables[name] = { 'came at': to }
      const sent = requestIn(parameters, role)
      if (sent !== undefined) requests.push(sent)
    }
    // Only a moment with a text is told: the label of one without might say what whoever takes part is to find out.
    const told = due.map(one => one.parameters).filter(said => said.say !== undefined)
    if (told.length > 0) variables[card] = {
      label: told.flatMap(said => said.label ?? []).join(', '), say: told.map(said => said.say).join(' '),
      show: [...new Set(told.flatMap(said => said.show as readonly string[]))], 'told at': to,
    }
    return { variables, requests: fromRole(read, role, requests) }
  },
})
