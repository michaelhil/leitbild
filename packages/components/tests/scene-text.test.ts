// A scene as people read it (src/scene-text.ts): worked out from the record and the program's words each time, the same
// every time; the full view says everything in the order things happen, the briefing only what a participant is told; a
// word nobody describes is said by its name and listed.
import { expect, test } from 'bun:test'
import { sceneText, written, type SceneWords } from '../src/index.ts'
import { halden } from './scene-example.ts'

const record = { ...written(halden, { objectives: ['Keep the plant running'], notes: { author: 'A. Author', checks: 'Both units at power\nNo call waits' } }), told: { objectives: ['Keep the plant running'], notes: { author: 'A. Author', checks: 'Both units at power\nNo call waits' }, says: [{ event: 'call', at: 30, guidance: { title: 'A call', message: 'Answer it' } }], version: 2 } }
const words: SceneWords = {
  label: is => ({ plant: 'Power plant', grid: 'Grid', ambulance: 'Ambulance', call: 'Call' } as Record<string, string>)[is],
  settings: is => is === 'ambulance' ? { colour: { values: ['yellow', 'blue'], label: 'Colour' }, crew: { allowed: [1, 4], unit: 'people', description: 'How many ride in it' } } : undefined,
  values: is => ({ set: is === 'ambulance' ? { colour: 'blue' } : {}, faults: [] }),
  conditions: { weather: { holds: 'table', description: 'The weather at the beginning' } },
  tells: (who, tell) => who === 'ambulance' && tell === 'drive' ? 'Sends it on its way' : undefined,
}
const full = sceneText(record, words), briefing = sceneText(record, words, 'briefing')

test('the same record and words give the same text, and the text follows the record', () => {
  expect(sceneText(structuredClone(record), words)).toBe(full)
  expect(sceneText({ ...record, arranged: { ...halden, label: 'Halden again' } }, words)).toStartWith('# Halden again\n')
})

test('the full view: when and where, what is there by kind, connections with their graph, who takes part, the timeline, objectives and notes', () => {
  const heads = full.split('\n').filter(l => l.startsWith('## '))
  expect(heads).toEqual(['## When and where', '## What is there', '## Connections', '## Who takes part', '## What happens', '## Objectives', '## Notes', '## Words without a description'])
  expect(full).toContain('- Begins 2026-10-30 at 04:00 UTC')
  // a setting in its declaration's words; one the component holds of itself is not said
  expect(full).toContain('Kept setting Blue ambulance (`blue-ambulance`): Ambulance (`ambulance`), with crew: 2 people')
  expect(full).not.toContain('Colour: blue')
  expect(full).toContain('> crew: How many ride in it')
  // places on the earth, with how far and which way from the first thing named; places in metres in their parent's frame
  expect(full).toContain('- **Halden Unit 2** (`unit-2`): at 59.0850° N, 11.4770° E\n  - `building` as `building`: at (10, 0, 0) m, turned 90°')
  expect(full).toContain('- `grid`: at 59.1000° N, 11.4000° E, 4.7 km W of Halden Unit 2')
  expect(full).toContain('- `wall`: left: **Halden Unit 2** (`unit-2`) (its alarms); right: `quarry/loader-a`')
  expect(full).toContain('```mermaid\ngraph LR\n  n0["Halden Unit 2"]\n  n1["grid"]\n  n0 ---|"electrical"| n1\n```')
  expect(full).toContain('- Role **One person** (`one`), plays Driver, Ambulance desk')
  // the timeline in the order things happen, what is said at an event among its acts, a tell's description once
  const times = [...full.matchAll(/^- \*\*(\d+):(\d\d)\*\*/gm)].map(m => Number(m[1]) * 60 + Number(m[2]))
  expect(times).toEqual([30, 60, 300])
  expect(full).toContain('- **00:30** A call (`call`)\n  - tells everyone "A call: Answer it"\n  - adds `c-1` as Call (`call`), at 59.1180° N')
  expect(full).toContain('  - tells `ambulance-1` "drive", with call `c-1`\n  - sets priority of `c-1` to P1\n  - tells the plugin `weather` "clear-up"')
  expect(full).toContain('  - sets the condition weather: visibilityM 500\n')
  expect(full).toContain('> "drive": Sends it on its way')
  expect(full).toContain('```mermaid\ntimeline\n  title Halden\n  00m30s : A call\n  01m00s : answer\n  05m00s : rain\n```')
  expect(full).toContain('**checks**:\n\n- Both units at power\n- No call waits')
})

test('a word without a label or description is said by its name and listed at the end', () => {
  const listed = full.slice(full.indexOf('## Words without a description'))
  expect(listed).toContain('- components without a label: building, desk, quarry, screen, desk-crew')
  expect(listed).toContain('- `screen`: left, right')
  expect(listed).toContain('- `the plugin weather`: tell clear-up')
  expect(listed).not.toContain('`ambulance`')
  expect(listed).not.toContain('conditions')
})

test('the briefing: what a participant is told, and nothing of the things, their settings or the script', () => {
  const heads = briefing.split('\n').filter(l => l.startsWith('## '))
  expect(heads).toEqual(['## When and where', '## Who takes part', '## Objectives'])
  for (const hidden of ['ambulance-1', 'c-1', '"drive"', 'visibilityM 500', 'A. Author', ' km ', 'Halden Unit 2']) expect(briefing).not.toContain(hidden)
  expect(briefing).toContain('- The map opens at 59.1000° N, 11.4000° E, zoom 12.')
})

test('a scene with nothing but its name says only that', () => {
  expect(sceneText({ arranged: { format: 'scene/1', id: 'empty', label: 'Empty', conditions: {}, parts: {} }, told: { version: 0 } })).toBe('# Empty\n\nScene `empty`, version 0.\n')
})
