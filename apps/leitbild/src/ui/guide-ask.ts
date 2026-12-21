// The guide's Ask page (plan v2 §4.3): a chip or a typed question opens a
// fresh Assistant conversation through `assistant-handoff.ts`. This module
// holds what the page decides itself: what is sent and titled, the line under
// the question box, and the progress shown per step.

import { guideConversationTitle, handoffStatusText, type AssistantHandoffRequest, type AssistantHandoffStep } from './assistant-handoff.ts'
import { QUESTION_MAX_LENGTH, type GuidePrompt } from './guide-content.ts'

export type GuideQuestion =
  /** A prompt chip. */
  | { readonly kind: 'suggestion'; readonly prompt: GuidePrompt }
  /** The one-row question box; the last chapter viewed in this modal session, if any. */
  | { readonly kind: 'question'; readonly text: string; readonly lastPageTitle: string | null }

export const EMPTY_QUESTION_TEXT = 'Type a question first'
export const ANSWER_TIME_TEXT = 'A new conversation opens on the Assistant\'s page. Answers usually take up to two minutes. Conversations are public.'

/** The visible error for the question box, or null when it can be sent. */
export const questionError = (text: string): string | null => {
  const trimmed = text.trim()
  if (!trimmed) return EMPTY_QUESTION_TEXT
  if (trimmed.length > QUESTION_MAX_LENGTH) return `Use at most ${QUESTION_MAX_LENGTH} characters`
  return null
}

/**
 * The hand-off request. A chip sends its prompt and names the conversation
 * after its label; a typed question names it after its own first words.
 */
export const guideHandoffRequest = (question: GuideQuestion): AssistantHandoffRequest =>
  question.kind === 'suggestion'
    ? { text: question.prompt.prompt, title: guideConversationTitle(question.prompt.label), origin: { kind: 'guide-suggestion' } }
    : { text: question.text, origin: { kind: 'guide-question', lastPageTitle: question.lastPageTitle } }

/** What the user asked, as shown in the progress panel. */
export const questionText = (question: GuideQuestion): string =>
  question.kind === 'suggestion' ? question.prompt.label : question.text.trim()

export type AskStepId = 'conversation' | 'question'
export type AskStepState = 'pending' | 'active' | 'done'

export interface AskProgress {
  readonly steps: ReadonlyArray<{ readonly id: AskStepId; readonly label: string; readonly state: AskStepState }>
  /** The one `role="status"` sentence for the latest step. */
  readonly status: string
}

export const INITIAL_ASK_PROGRESS: AskProgress = {
  steps: [
    { id: 'conversation', label: 'Open a new conversation', state: 'active' },
    { id: 'question', label: 'Send your question', state: 'pending' },
  ],
  status: '',
}

/** Advances the progress for one hand-off step. */
export const askProgress = (previous: AskProgress, step: AssistantHandoffStep): AskProgress => {
  const at = step.kind === 'opening-conversation' ? 0 : 1
  return {
    steps: previous.steps.map((item, index) => ({ ...item, state: index < at ? 'done' : index === at ? 'active' : 'pending' })),
    status: handoffStatusText(step),
  }
}
