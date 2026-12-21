import { describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { openAssistantConversation } from './assistant-handoff.ts'
import { askProgress, guideHandoffRequest, INITIAL_ASK_PROGRESS, questionError, questionText } from './guide-ask.ts'
import { guidePage, type GuidePrompt } from './guide-content.ts'
import { fakeFetch, json } from './host-fetch-fake.test-support.ts'

const WS = RESERVED_WORKSPACE.id
const page = guidePage('ask')
const firstPrompt = (): GuidePrompt => {
  if (page.kind !== 'ask') throw new Error('The last page is the Ask page')
  return page.prompts[0]!
}

describe('what the Ask page sends', () => {
  test('a chip sends its prompt and names the conversation after its label', () => {
    expect(guideHandoffRequest({ kind: 'suggestion', prompt: firstPrompt() })).toEqual({
      text: 'What can I try in Leitbild in my first ten minutes? Point me to the demos and wiki pages that fit.',
      title: 'Getting started: What can I try in my first ten minutes?',
      origin: { kind: 'guide-suggestion' },
    })
  })

  test('a typed question says which chapter was viewed last and is named after its first words', () => {
    expect(guideHandoffRequest({ kind: 'question', text: 'Can two people share one plant?', lastPageTitle: 'The nuclear plant' })).toEqual({
      text: 'Can two people share one plant?', origin: { kind: 'guide-question', lastPageTitle: 'The nuclear plant' },
    })
    expect(questionText({ kind: 'question', text: '  Can two people share one plant? ', lastPageTitle: null })).toBe('Can two people share one plant?')
  })

  test('an empty or over-long question is refused with visible text', () => {
    expect(questionError('   ')).toBe('Type a question first')
    expect(questionError('x'.repeat(501))).toBe('Use at most 500 characters')
    expect(questionError('Where is Halden?')).toBeNull()
  })

  test('one chip click opens a fresh, titled conversation with its visible "Asked from" line (C7)', async () => {
    const host = fakeFetch()
      .on('GET', `/api/workspaces/${WS}/capabilities?moduleId=agents`, json({ capabilities: [{ id: 'agents.assistance.open', scope: { kind: 'workspace' } }] }))
      .on('POST', `/api/workspaces/${WS}/capabilities/agents.assistance.open/invoke`, json({ result: { resource: { workspaceId: WS, id: 'room-7' } } }, 201))
    const handoff = await openAssistantConversation(guideHandoffRequest({ kind: 'suggestion', prompt: firstPrompt() }), { fetch: host.fetch })
    expect(host.calls.at(-1)!.body).toEqual({
      input: {
        prompt: 'What can I try in Leitbild in my first ten minutes? Point me to the demos and wiki pages that fit.\n\nAsked from: Getting started guide · suggested question',
        conversation: 'new',
        title: 'Getting started: What can I try in my first ten minutes?',
      },
      actor: { kind: 'human' },
    })
    expect(handoff.destination).toBe(`/workspaces/${WS}/agents?room=room-7&view=focused`)
  })
})

describe('progress', () => {
  test('one status sentence per step', () => {
    let progress = askProgress(INITIAL_ASK_PROGRESS, { kind: 'opening-conversation' })
    expect(progress.status).toBe('Opening a new conversation…')
    expect(progress.steps.map(step => step.state)).toEqual(['active', 'pending'])
    progress = askProgress(progress, { kind: 'sending-question' })
    expect(progress.status).toBe('Sending your question…')
    expect(progress.steps.map(step => step.state)).toEqual(['done', 'active'])
  })
})
