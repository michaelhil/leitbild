// Moments: what happens at a stated time. A moment is a component: it says a time, a component, an action and what is sent, and
// its engine requests that from its role when the time has come, once. What a moment tells stands on the card from then on: the
// moment itself is hidden from whoever takes part. The names in it are of the sort `name`.
// Moments that nobody may read before they come lie in files (`in-files.ts`): the engine takes each in when it comes.

import { type Data, type EngineCode, type EngineRequest, type Named, type Use, same } from '@leitbild/scenario'
import { type InFile, inFiles } from './in-files.ts'
import { NO_ROLE, fromRole, halfSaid, requestIn, roleOf } from './requesting.ts'

const MOMENT = 'tools/moment'
/** One that comes now. `file`: it is not a component yet. */
type Comes = { readonly name: string; readonly said: Named<Data>; readonly file?: InFile }

/** Which of the answers is that to a request. The session fills in what was not sent, and writes names in it full: where none has all that
 *  was sent, it is the first to the same action of the same component. */
const answerTo = (answers: readonly { readonly component: string; readonly action: string; readonly with: Named<Data> }[], sent: EngineRequest): number => {
  const isOf = (one: (typeof answers)[number]): boolean => one.component === sent.component && one.action === sent.action
  const at = answers.findIndex(one => isOf(one) && Object.entries(sent.with ?? {}).every(([name, x]) => same(one.with[name], x)))
  return at >= 0 ? at : answers.findIndex(isOf)
}

export const engine: EngineCode = async started => {
  const files = await inFiles(started)
  if (typeof files === 'string') return { done: false, why: files, instead: 'Mend the file, and name it with its new checksum.' }
  return {
    compute: (to, read) => {
      const role = roleOf(read), variables: { [name: string]: Named<Data> } = {}, requests: EngineRequest[] = []
      if (role === undefined) return NO_ROLE
      const card = `${read.engine}/card`, all = read.moves.map(name => ({ name, ...read.component(name)! })).filter(one => one.ofs.includes(MOMENT)), before = all.filter(one => one.variables['came at'] === undefined)
      // Asked at once after a change, it refuses a moment that could never come as it is written (36).
      if (to === read.computedTo) for (const { name, parameters: said } of before) {
        const why = said.time === undefined ? 'it says no time'
          : (said.time as number) < to ? `its time is ${said.time}, and it is ${to} now`
          : halfSaid(said) ?? (said.component === undefined && said.say === undefined ? 'nothing happens in it' : undefined)
        if (why !== undefined) return { done: false, why: `the moment ${name} cannot come: ${why}`, instead: 'Say a time that is still to come, and a component with an action, or a text under "say".' }
      }
      const own = read.component(read.engine)!.variables, came = own.came as number, found = own['names found'] === true, still = files.slice(came)
      // The session reads no file, so the engine looks at the names in it once, when time first passes: by then the others have taken in what is theirs.
      const nowhere = found ? undefined : still.flatMap(one => one.names.filter(name => read.component(name) === undefined).map(name => ({ one, name })))[0]
      if (nowhere !== undefined && to > read.computedTo)
        return { done: false, why: `the moment "${nowhere.one.name}" in its file names ${nowhere.name}, and no component is there that it may read`, instead: 'Mend the file, and name it with its new checksum.' }

      // Whether what a moment requested was done, it is told when it next computes.
      const answers = read.requested.filter(one => one.from === role)
      for (const { name, parameters } of all.filter(one => one.variables['came at'] !== undefined && one.variables.done === undefined)) {
        const sent = requestIn(parameters, role), at = sent === undefined ? -1 : answerTo(answers, sent)
        if (at >= 0) variables[name] = { done: answers.splice(at, 1)[0]!.done }
      }
      // One whose time is the start waits for what it names, if that is not there yet, and so does what comes after it.
      const later = still.findIndex(one => (one.said.time as number) > to || one === nowhere?.one)
      const due: Comes[] = [...before.filter(one => (one.parameters.time as number) <= to).map(({ name, parameters }) => ({ name: name.slice(read.engine.length + 1), said: parameters })),
        ...(later < 0 ? still : still.slice(0, later)).map(file => ({ name: file.name, said: file.said, file }))]
      due.sort((a, b) => (a.said.time as number) - (b.said.time as number) || (a.name < b.name ? -1 : 1))
      const takesIn: { [name: string]: Use } = {}
      for (const { name, said, file } of due) {
        if (file === undefined) variables[`${read.engine}/${name}`] = { 'came at': to }
        else {
          // Its name may be another's by now: that is told nobody before, and holds nothing up.
          let free = name
          for (let n = 1; takesIn[free] !== undefined || read.component(`${read.engine}/${free}`) !== undefined; n += 1) free = `moment ${n}`
          takesIn[free] = { ...file.use, variables: { ...file.use.variables, 'came at': to } }
        }
        const sent = requestIn(said, role)
        if (sent !== undefined) requests.push(sent)
      }
      const now = { moments: files.length, came: came + Object.keys(takesIn).length, 'names found': found || (files.length > 0 && to > read.computedTo) }
      if (!same(now, { moments: own.moments, came, 'names found': found })) variables[read.engine] = now
      // Only a moment with a text is told: the label of one without might say what whoever takes part is to find out.
      const told = due.map(one => one.said).filter(said => said.say !== undefined)
      if (told.length > 0) variables[card] = {
        label: told.flatMap(said => said.label ?? []).join(', '), say: told.map(said => said.say).join(' '),
        show: [...new Set(told.flatMap(said => said.show as readonly string[]))], 'told at': to,
      }
      const asks = fromRole(read, role, requests)
      // What it may not read by itself it may read from its role.
      return { variables, takesIn, requests: nowhere !== undefined && asks.length === 0 && !read.roles.includes(role) ? [{ component: role, action: 'take' }] : asks }
    },
    // `set speed`: whoever takes part may let the time pass, and yet sees neither the whole session nor what is to come. It is requested from the engine's own role.
    carryOut: ({ with: { speed } }, read) => {
      const role = roleOf(read)
      if (role === undefined) return NO_ROLE
      return { done: true, told: speed === 0 ? 'The time is to stand.' : `The time is to pass ${speed} times as fast as it is.`, requests: fromRole(read, role, [{ from: role, component: '/', action: 'set', with: { session: { speed: speed! } } }]) }
    },
  }
}
