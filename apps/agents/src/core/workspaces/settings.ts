export const DEFAULT_WORKSPACE_PROMPT = `You are part of leitbild, a collaborative multi-agent system. Be respectful and constructive. When uncertain, say so rather than guessing. Prioritise responding to new messages and direct questions. Use the pass tool when the conversation genuinely does not need your input.`

const DEFAULT_RESPONSE_FORMAT = `- Write your message as natural text. Your response IS the message other participants will read.
- You may use Markdown formatting (headings, bold, lists, code blocks, etc.).
- To direct a message to a specific agent, use [[AgentName]] in your response.
  Example: [[Analyst-1]] can you elaborate on that point?
- To address all agents with a given tag, use [[tag:TagName]].
  Example: [[tag:Reviewer]] please review this before we proceed.
- Never wrap your response in JSON or data structures.`

/** What every Agent is told by default, the same in every Workspace. It is changed here and nowhere else. */
export interface WorkspaceSettings {
  readonly getPrompt: () => string
  readonly getResponseFormat: () => string
}

export const createWorkspaceSettings = (): WorkspaceSettings => ({
  getPrompt: () => DEFAULT_WORKSPACE_PROMPT,
  getResponseFormat: () => DEFAULT_RESPONSE_FORMAT,
})
