// A solver made up for tests: every task starts as soon as those before it are finished, at any hour and with the first crew that may
// do it. It is quick and always the same, and keeps no rule but a hard hour.
import type { Data, Named } from '@leitbild/scenario'
import type { Inputs, Option, Row, Solver, WhatIf } from '../solver.ts'

const HOUR = 3_600_000
const rowsOf = (inputs: Inputs): readonly Row[] => {
  const done = new Map<string, Row>(), from = Date.parse(inputs.settings.dataDate)
  const place = (key: string): Row => {
    const was = done.get(key)
    if (was !== undefined) return was
    const job = inputs.jobs.find(one => one.key === key)!, start = Math.max(from, ...inputs.links.filter(link => link.to === key).map(link => Date.parse(place(link.from).finishes)))
    const row = { task: key, starts: new Date(start).toISOString(), finishes: new Date(start + job.duration.value * HOUR).toISOString(), by: job.needs.map(need => need.anyOf[0]!), spare: 0 }
    done.set(key, row)
    return row
  }
  return inputs.jobs.map(job => place(job.key))
}
const optionOf = (inputs: Inputs, key: string, label: string, buys: readonly string[], asked?: WhatIf): Option => {
  const rows = rowsOf(inputs), due = asked?.also?.[0], late = due?.kind === 'due' && rows.find(row => row.task === due.job)!.finishes > due.finishBy
  return {
    key, label, is: late ? 'cannot be done' : 'fits', says: late ? 'The chain of tasks is longer than that.' : 'Every task has its hour.', notes: [], cost: buys.length * 24_000, buys, rows: late ? [] : rows,
    held: { key, label, buys } as Named<Data>,
  }
}
/** What was made up of it, for a test to look at. */
export type MadeUp = Solver & { ended: boolean; readonly asked: Parameters<Solver['workOut']>[0][] }
export const solverMadeUp = (): MadeUp => {
  const made: MadeUp = {
    ended: false, asked: [],
    check: inputs => inputs.jobs.filter(job => job.needs.length === 0).map(job => ({ about: [job.key], why: `${job.title} needs a crew.`, stops: true })),
    workOut: async asked => {
      made.asked.push(asked)
      const { inputs, variants, before } = asked, buys = inputs.purchases.filter(one => one.allowed).map(one => one.key)
      if (variants !== undefined) return { options: [...before.map(held => optionOf(inputs, held.key as string, held.label as string, held.buys as readonly string[])), optionOf(inputs, 'tried', variants[0]!.label, variants[0]!.buy ?? [], variants[0])], ...(before.length > 0 ? { best: 'plain' } : {}) }
      return { options: [optionOf(inputs, 'plain', 'With the crews that are there', []), ...(buys.length > 0 ? [optionOf(inputs, 'bought', 'With all that can be bought', buys)] : [])], best: 'plain' }
    },
    explain: async ({ ask, task, inputs }) => [`${ask}: ${inputs.jobs.find(job => job.key === task)?.title ?? 'all of it'}`],
    retime: async ({ inputs }) => ({ rows: rowsOf(inputs), breaks: [] }),
    end: () => { made.ended = true },
  }
  return made
}
