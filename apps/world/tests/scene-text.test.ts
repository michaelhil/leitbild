// Every scene World ships, as people read it (packages/components, sceneText, with World's words: core/scenes/scene-words.ts):
// each renders in both views, the same every time, says no word that is in neither the scene, World's declarations nor the
// renderer's own sentences, and tells its timeline in the order it happens.
import { sceneText, type Scene } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { sceneWords } from '../src/core/scenes/scene-words.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenes, worldForm } from '../src/scenes/definitions.ts'

const installed = createWorldApplicationAssembly({ routing: createDirectRoutingAdapter() }).runtimeAdapters
  .flatMap(({ id: runtimeId, pluginId, capabilities }) => capabilities.map(capability => ({ pluginId, runtimeId, capability })))
const words = sceneWords(worldForm, installed)

const tokens = (text: string) => new Set(text.toLowerCase().match(/\p{L}{3,}/gu) ?? [])
const renderer = readFileSync(Bun.resolveSync('@shared/components/scene-text', import.meta.dir), 'utf8')
/** Every word World declares about the words of a scene. */
const declared = JSON.stringify([...worldForm.library.comps.keys()].map(is => [words.label?.(is), words.settings?.(is)]))
  + JSON.stringify(words.conditions) + JSON.stringify(installed.map(({ capability }) => [capability.title, capability.description]))
const known = tokens(renderer + declared)

describe('the text of every shipped scene', () => {
  test('there are seventeen', () => expect(builtinScenes.length).toBe(17))
  for (const record of builtinScenes) {
    const scene = record.arranged as Scene
    test(scene.id, () => {
      const full = sceneText(record, words), briefing = sceneText(record, words, 'briefing')
      expect(sceneText(structuredClone(record), words)).toBe(full)
      expect(sceneText(structuredClone(record), words, 'briefing')).toBe(briefing)
      expect(full).toStartWith(`# ${scene.label}\n`)
      const own = tokens(JSON.stringify(record))
      expect([...tokens(full)].filter(w => !own.has(w) && !known.has(w))).toEqual([])
      const times = [...full.matchAll(/^- \*\*(\d+):(\d\d)\*\*/gm)].map(m => Number(m[1]) * 60 + Number(m[2]))
      expect(times).toEqual([...times].sort((a, b) => a - b))
      expect(times.length > 0).toBe(Object.keys(scene.events ?? {}).length > 0 || Array.isArray((record.told as { says?: unknown }).says))
      // The briefing holds nothing of the things, the connections, the timeline or the notes.
      for (const head of ['## What is there', '## Connections', '## What happens', '## Notes', '## Words without a description']) expect(briefing).not.toContain(head)
      for (const id of Object.keys(scene.events ?? {})) expect(briefing).not.toContain(`\`${id}\``)
    })
  }
})
