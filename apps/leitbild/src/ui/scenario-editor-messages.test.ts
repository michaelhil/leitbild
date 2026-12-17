import { expect, test } from 'bun:test'
import { scenarioEditorSceneSchema } from '@leitbild/contracts'
import { readScenarioEditorMessage, sameSavedScene } from './scenario-editor-messages.ts'
import { WS } from './workspace-page.test-support.ts'

const origin = 'https://leitbild.test'
const source = {} as Window
const documentId = '6174f46b-f26f-42db-ad13-adb76ae4bb59'
const workspaceId = WS
const editor = { origin, source, documentId, workspaceId }
const subject = scenarioEditorSceneSchema.parse({
  workspaceId, moduleId: 'world', type: 'world.simulation-run', id: 'run-01kcj3s9w0e2v7t5q8r4m6n1p3',
})
const data = { type: 'leitbild:scene-open', documentId, requestId: 1, subject } as const

test('an editor\'s open must come from the active same-origin Workspace document', () => {
  expect(readScenarioEditorMessage({ origin, source, data }, editor)).toEqual(data)
  expect(readScenarioEditorMessage({ origin: 'https://other.test', source, data }, editor)).toBeNull()
  expect(readScenarioEditorMessage({ origin, source: {} as Window, data }, editor)).toBeNull()
  expect(readScenarioEditorMessage({ origin, source, data: { ...data, documentId: crypto.randomUUID() } }, editor)).toBeNull()
  expect(readScenarioEditorMessage({
    origin, source, data: { ...data, subject: { ...subject, workspaceId: crypto.randomUUID() } },
  }, editor)).toBeNull()
  expect(readScenarioEditorMessage({
    origin, source, data: { ...data, subject: { ...subject, moduleId: 'agents', type: 'agents.room-definition' } },
  }, editor)).toBeNull()
  expect(readScenarioEditorMessage({
    origin, source, data: { ...data, subject: { ...subject, type: 'world.scenario' } },
  }, editor)).toBeNull()
})

test('an editor\'s open names the scene it saved', () => {
  expect(sameSavedScene(subject, { ...subject })).toBe(true)
  expect(sameSavedScene(subject, scenarioEditorSceneSchema.parse({ ...subject, id: 'run-01kcj3s9w0e2v7t5q8r4m6n1p4' }))).toBe(false)
})
