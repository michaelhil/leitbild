import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error Svelte declares no types for what its compiled code calls.
import * as runtime from 'svelte/internal/client'
import { compileModule } from 'svelte/compiler'

// The procedure window (ProcedureSystemModal.svelte) asks for the list of the source its unit's plugin names, on opening,
// on refreshing and when it goes on to a unit of another plugin. World answers a list asked for without a source only
// where the scene has units of one source. Here the window's own loading and its own change of unit run, taken from its
// file, with the page, the session and the loading of one procedure around them written out.

const modal = readFileSync(join(import.meta.dir, '..', 'src', 'ui', 'procedures', 'ProcedureSystemModal.svelte'), 'utf8').replaceAll('\r\n', '\n')
const part = (begins: string, ends: string): string => {
  const from = modal.indexOf(begins)
  expect(from).toBeGreaterThan(0)
  return modal.slice(from, modal.indexOf(ends, from) + ends.length)
}

interface Unit { readonly plantId: string; readonly provider: { readonly sourceId: string } }
interface Window {
  readonly load: (refresh?: boolean) => Promise<void>; readonly goesTo: (unit: Unit) => void
  readonly asked: ReadonlyArray<readonly [sourceId: string | undefined, refresh: boolean]>; readonly shown: () => string | undefined; readonly close: () => void
}

const openWindow = (first: Unit): Window => {
  const script = new Bun.Transpiler({ loader: 'ts' }).transformSync(`
    export const open = (first, untrack) => {
      const sceneId = 'scene', initialProcedureId = undefined, inputFocus = undefined, disposed = false, runs = [], procedureLoadRows = []
      let unit = $state.raw(first)
      const currentProvider = $derived(unit.provider), currentScope = $derived({ plantId: unit.plantId })
      let document = null, selectedProcedureId = null, catalog = null, catalogRequest = 0, catalogSourceId, observationScopeKey
      let loading, refreshing, error, loadStages, csfEvaluations, csfReadAt, tagValidation, openStepInfoId
      const nothing = () => undefined, createLoadStages = nothing, setLoadStage = nothing, procedureRunInEffect = nothing, closeTag = nothing, closeBasis = nothing, errorMessage = String
      const asked = []
      const session = {
        readCatalog: async (refresh, sourceId) => { asked.push([sourceId, refresh]); return { procedures: [{ procedureId: 'first of ' + sourceId }] } },
        refreshRuns: async () => undefined,
      }
      const loadProcedure = async procedureId => { document = { procedureId } }
      ${part('  const loadCatalogAndRuns = async (', '\n  }\n')}
      const close = $effect.root(() => {
        ${part('  $effect(() => {\n    const key = JSON.stringify([sceneId, currentScope.plantId', '\n  })\n')}
      })
      return { load: loadCatalogAndRuns, goesTo: next => { unit = next }, asked, shown: () => document?.procedureId, close }
    }`)
  const { js } = compileModule(script, { filename: 'window.svelte.js', generate: 'client' })
  const body = js.code.replace(/^import .*$/gmu, '').replace('export const open', 'const open')
  const { open } = new Function('$', `${body}\nreturn { open }`)(runtime) as { open: (first: Unit, untrack: <T>(read: () => T) => T) => Window }
  const window = open(first, runtime.untrack)
  runtime.flush()
  return window
}
const settled = async (): Promise<void> => { runtime.flush(); await new Promise<void>(resolve => { setImmediate(resolve) }) }
const unit = (plantId: string, sourceId: string): Unit => ({ plantId, provider: { sourceId } })

test('the procedure window asks for the procedures of the source written for its unit, also after going on to another', async () => {
  const window = openWindow(unit('a1', 'source-a'))
  await window.load()
  await window.load(true)
  expect([window.asked, window.shown()]).toEqual([[['source-a', false], ['source-a', true]], 'first of source-a'])
  // Another unit of the same plugin has the same procedures: the window stays with the one it shows.
  window.goesTo(unit('a2', 'source-a')); await settled()
  expect([window.asked.length, window.shown()]).toEqual([2, 'first of source-a'])
  window.goesTo(unit('b1', 'source-b')); await settled()
  expect([window.asked.slice(2), window.shown()]).toEqual([[['source-b', false]], 'first of source-b'])
  window.close()
})
