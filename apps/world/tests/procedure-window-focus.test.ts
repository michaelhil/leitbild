import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error Svelte declares no types for what its compiled code calls.
import * as runtime from 'svelte/internal/client'
import { compileModule } from 'svelte/compiler'

// The procedure window (ProcedureSystemModal.svelte) answers a request to show a procedure once. Its page passes the same
// request again with every new reading of the unit. Here the window's own effect runs, taken from its file, with the page
// and the loading of a procedure around it written out.

const modal = readFileSync(join(import.meta.dir, '..', 'src', 'ui', 'procedures', 'ProcedureSystemModal.svelte'), 'utf8')

interface Entry { readonly focusRequest?: number; readonly initialProcedureId?: string; readonly inputFocus?: object }
interface Window { readonly page: (entry: Entry) => void; readonly goesOnTo: (procedureId: string) => void; readonly shown: () => string | undefined; readonly focused: () => number; readonly close: () => void }

const openWindow = (first: Entry): Window => {
  const from = modal.indexOf("  // Opening this unit's procedures again focuses this window"), to = modal.indexOf('\n  })\n', modal.indexOf('$effect(', from)) + 6
  expect(from).toBeGreaterThan(0)
  // A property of a component is read from what its page passed last.
  const effect = modal.slice(from, to).replace(/\b(focusRequest|initialProcedureId|inputFocus)\b/gu, '(entry.$1)').replace('(entry.focusRequest)', '(entry.focusRequest ?? 0)')
  const taken = /let takenFocusRequest = 0/u.exec(modal)?.[0] ?? ''
  const { js } = compileModule(`
    export const open = (first, untrack) => {
      let entry = $state.raw(first), document = $state.raw(undefined), focused = 0
      ${taken}
      const procedureWindowElement = { focus: () => { focused++ } }
      const loadProcedure = procedureId => { document = { procedureId } }
      const close = $effect.root(() => {
        ${effect}
      })
      return { page: next => { entry = next }, goesOnTo: loadProcedure, shown: () => document?.procedureId, focused: () => focused, close }
    }`, { filename: 'window.svelte.js', generate: 'client' })
  const body = js.code.replace(/^import .*$/gmu, '').replace('export const open', 'const open')
  const { open } = new Function('$', `${body}\nreturn { open }`)(runtime) as { open: (first: Entry, untrack: <T>(read: () => T) => T) => Window }
  const window = open(first, runtime.untrack)
  runtime.flush()
  return window
}

test('the procedure window carries out a request once, and stays with the procedure a person went on to', () => {
  const window = openWindow({ focusRequest: 1, initialProcedureId: 'TRIP' })
  expect([window.shown(), window.focused()]).toEqual(['TRIP', 1])
  window.goesOnTo('PUMPS'); runtime.flush()
  // New readings of the unit: the page passes a new object with the same request in it.
  for (let reading = 0; reading < 3; reading++) { window.page({ focusRequest: 1, initialProcedureId: 'TRIP' }); runtime.flush() }
  expect([window.shown(), window.focused()]).toEqual(['PUMPS', 1])
  // The same tab pressed again is a new request.
  window.page({ focusRequest: 2, initialProcedureId: 'TRIP' }); runtime.flush()
  expect([window.shown(), window.focused()]).toEqual(['TRIP', 2])
  window.close()
})
