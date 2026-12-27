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

interface Run { readonly runId: string; readonly currentStepId: string }
interface Jumping { readonly press: () => Promise<void>; readonly runsTo: (stepId: string) => void; readonly jumps: () => ReadonlyArray<string>; readonly close: () => void }

/** The window's own code from its pending jump to the end of completeStepAndJump, with a run and a World that answers when the test says so. */
const openAtStep = (given: { readonly transition: () => Promise<void>; readonly refresh: () => Promise<void> }): Jumping => {
  const from = modal.indexOf('  let jumpTo = $state'), to = modal.indexOf('\n  }\n', modal.indexOf('const completeStepAndJump = async', from)) + 5
  expect(from).toBeGreaterThan(0)
  const own = new Bun.Transpiler({ loader: 'ts', target: 'browser' }).transformSync(modal.slice(from, to))
  const { js } = compileModule(`
    export const open = given => {
      let activeRun = $state.raw({ runId: 'run-1', currentStepId: 'one' }), error = null
      const selectedRun = activeRun, document = {}, sceneId = 'scene-1', jumps = [], CSS = { escape: text => text }
      const procedureStepById = (_document, id) => ({ id }), tick = async () => {}
      const transitionProcedureRun = given.transition, refreshRuns = given.refresh
      const procedureDocumentBodyElement = { querySelector: which => ({ focus: () => {}, scrollIntoView: ({ behavior }) => { jumps.push(which + ' ' + behavior) } }) }
      let press
      const close = $effect.root(() => {
        ${own}
        press = () => completeStepAndJump({ id: 'one', branches: [] }, { targetKind: 'step', target: 'two' })
      })
      return { press, runsTo: currentStepId => { activeRun = { runId: 'run-1', currentStepId } }, jumps: () => jumps, close }
    }`, { filename: 'jump.svelte.js', generate: 'client' })
  const body = js.code.replace(/^import .*$/gmu, '').replace('export const open', 'const open')
  const { open } = new Function('$', `${body}\nreturn { open }`)(runtime) as { open: (given: { readonly transition: () => Promise<void>; readonly refresh: () => Promise<void> }) => Jumping }
  const window = open(given)
  runtime.flush()
  return window
}

test('the page stands at the new step as soon as that step opens, at once and once: nothing slides under the next press while the runs are still being read', async () => {
  let answer = (): void => {}
  const window = openAtStep({ transition: async () => {}, refresh: () => new Promise(resolve => { answer = resolve }) })
  const pressed = window.press()
  await Promise.resolve(); runtime.flush()
  expect(window.jumps()).toEqual([])
  // The run's own news arrives before the answer to the question for all runs.
  window.runsTo('two'); runtime.flush()
  expect(window.jumps()).toEqual(['[data-procedure-step-id="two"] instant'])
  answer(); await pressed; runtime.flush()
  expect(window.jumps()).toEqual(['[data-procedure-step-id="two"] instant'])
  window.close()
})

test('a step that World refuses to leave moves nothing, then or later', async () => {
  const window = openAtStep({ transition: async () => { throw new Error('refused') }, refresh: async () => {} })
  await expect(window.press()).rejects.toThrow('refused')
  window.runsTo('two'); runtime.flush()
  expect(window.jumps()).toEqual([])
  window.close()
})

/** The window's own startSelectedProcedure with its jump, on a page that still stands at the last step of an earlier run. */
const runPressed = async (given: { readonly start: () => Promise<void>; readonly otherOpened?: true }): Promise<{ readonly jumps: ReadonlyArray<string>; readonly error: unknown }> => {
  const piece = (first: string): string => { const from = modal.indexOf(first); expect(from).toBeGreaterThan(0); return modal.slice(from, modal.indexOf('\n  }\n', from) + 5) }
  const own = new Bun.Transpiler({ loader: 'ts', target: 'browser' }).transformSync(`${piece('  let jumpTo = $state').replace('$state', '')}\n${piece('  const startSelectedProcedure = async')}`)
  const open = new Function('given', `
    let activeRun = null, error = null, disposed = false, latestProcedureLoadRequest = 1
    const document = { procedureId: 'OUTLET', source: { sourceId: 'wiki', revision: '1' } }, sceneId = 'scene-1', currentScope = {}, jumps = [], CSS = { escape: text => text }
    const tick = async () => {}, recording = async (_what, work) => { await work() }, errorMessage = problem => problem.message, startProcedureRun = given.start
    const refreshRuns = async () => { activeRun = { runId: 'run-2', currentStepId: 'one' }; if (given.otherOpened) latestProcedureLoadRequest++ }
    const procedureDocumentBodyElement = { querySelector: which => ({ scrollIntoView: ({ behavior }) => { jumps.push(which + ' ' + behavior) } }) }
    ${own}
    return startSelectedProcedure().then(() => ({ jumps, error }))`) as (from: typeof given) => Promise<{ readonly jumps: ReadonlyArray<string>; readonly error: unknown }>
  return open(given)
}

test('a new run begins in sight: the page goes to its first step, once; not where another procedure was opened meanwhile, nor where World refuses the run', async () => {
  expect(await runPressed({ start: async () => {} })).toEqual({ jumps: ['[data-procedure-step-id="one"] instant'], error: null })
  expect(await runPressed({ start: async () => {}, otherOpened: true })).toEqual({ jumps: [], error: null })
  expect(await runPressed({ start: async () => { throw new Error('refused') } })).toEqual({ jumps: [], error: 'refused' })
})
