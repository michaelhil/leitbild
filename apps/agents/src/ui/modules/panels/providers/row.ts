// ============================================================================
// Row factory + status-dot helpers for the providers panel. Pure DOM — no
// event wiring; callers attach listeners after render.
// ============================================================================

import { retryRemainingSeconds } from '../../../lib/format-retry.ts'

export interface ProviderAvailability {
  sub: 'ok' | 'backoff' | 'unhealthy' | 'no_key' | 'disabled' | 'down'
  reason: string
  since: number
  retryAt: number | null
  modelCount: number
  consecutiveFailures: number
  lastError: { code: string; message: string } | null
  lastErrorAt: number | null
}

export interface FailureRecord {
  when: number
  provider: string
  model: string | null
  agentId: string | null
  code: string
  reason: string
}

export interface ProviderStatusEntry {
  name: string
  kind: 'cloud' | 'ollama'
  source: 'env' | 'stored' | 'none'
  enabled: boolean
  userEnabled: boolean
  hasKey: boolean
  // Local providers (kind=='cloud' but isLocal): hostname/URL configurable
  // via the same row, no key required. Cloud providers ignore.
  isLocal?: boolean
  baseUrl?: string
  maxConcurrent: number | null
  availability: ProviderAvailability
  recentFailures: ReadonlyArray<FailureRecord>
}

// Where to send users to get an API key. Top-level consoles are more stable
// than deep-link API-keys pages. Maintained inline here — edit when dashboards
// move.
//
// The record's key type is `CloudProviderName | 'ollama'`, so adding a new
// provider to PROVIDER_PROFILES (which narrows CloudProviderName) forces a
// matching entry here — TypeScript refuses to build otherwise. Prevents
// forgotten URL updates without crossing server-side LLM config into UI
// concerns.
import type { CloudProviderName } from '../../../../llm/providers-config.ts'
const PROVIDER_URLS: Record<CloudProviderName | 'ollama', string> = {
  anthropic:  'https://console.anthropic.com',
  openai:     'https://platform.openai.com',
  kimi:       'https://platform.moonshot.ai',
  gemini:     'https://aistudio.google.com',
  cerebras:   'https://cloud.cerebras.ai',
  groq:       'https://console.groq.com',
  openrouter: 'https://openrouter.ai',
  mistral:    'https://console.mistral.ai',
  sambanova:  'https://cloud.sambanova.ai',
  llamacpp:   'https://github.com/ggml-org/llama.cpp',
  ollama:     'https://ollama.com',
}

const dotColourClass = (sub: ProviderAvailability['sub']): string => {
  if (sub === 'ok') return 'bg-success'
  if (sub === 'backoff') return 'bg-warning'
  if (sub === 'down' || sub === 'unhealthy') return 'bg-danger'
  // disabled + no_key both render as gray; disabled gets the slash overlay.
  return 'bg-border-strong'
}

const availabilityText = (availability: ProviderAvailability): string => {
  if (availability.sub === 'backoff' && availability.retryAt !== null) {
    const remainingS = retryRemainingSeconds(availability.retryAt)
    const reason = availability.reason || 'backoff'
    return `${reason} — retries allowed in ${remainingS}s`
  }
  if (availability.sub === 'unhealthy') {
    const last = availability.lastError?.message ? ` (${availability.lastError.message.slice(0, 80)})` : ''
    return `unhealthy — ${availability.consecutiveFailures} recent failures${last}`
  }
  if (availability.sub === 'down') return availability.reason || 'down'
  if (availability.sub === 'disabled') return 'disabled'
  if (availability.sub === 'no_key') return 'no key'
  return `ok — ${availability.modelCount} models`
}

const availabilityHint = (sub: ProviderAvailability['sub']): string =>
  sub === 'disabled' ? 'click to enable' : sub === 'no_key' ? 'paste a key to enable' : 'click to disable'

// The status dot + optional red slash: a `<button>` (16×16, a comfortable
// click target) that switches the provider on and off, or, read-only, a
// `<span>` that only tells.
const availabilityButton = (availability: ProviderAvailability, readOnly: boolean): string => {
  const dot = `<span class="inline-block w-2.5 h-2.5 rounded-full ${dotColourClass(availability.sub)}"></span>`
  const slash = availability.sub === 'disabled'
    ? `<span class="absolute inset-0 flex items-center justify-center pointer-events-none"
             aria-hidden="true"
             style="transform: rotate(-45deg)">
         <span class="block h-[2px] w-3.5 bg-danger rounded"></span>
       </span>`
    : ''
  // Tooltip is escaped against quote-injection via the attribute encoder.
  const text = availabilityText(availability)
  const tip = (readOnly ? text : `${text} · ${availabilityHint(availability.sub)}`)
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const tag = readOnly ? 'span' : 'button'
  return `<${tag} class="${readOnly ? '' : 'prov-dot-btn cursor-pointer '}relative w-4 h-4 flex items-center justify-center shrink-0" title="${tip}">
    ${dot}
    ${slash}
  </${tag}>`
}

export interface RowContext {
  readonly entry: ProviderStatusEntry
  readonly position: { readonly isFirst: boolean; readonly isLast: boolean }
  readonly orderLocked: boolean
  // Nothing on the row can be changed: it only tells (core/shared-changes.ts).
  readonly readOnly: boolean
}

export const renderRow = (ctx: RowContext): HTMLElement => {
  const { entry, position, orderLocked, readOnly } = ctx
  const row = document.createElement('div')
  row.className = 'border rounded px-2 py-1 bg-surface-muted flex items-center gap-2'
  row.dataset.provider = entry.name

  const locked = entry.source === 'env'
  const keyFieldId = `prov-key-${entry.name}`
  const urlFieldId = `prov-url-${entry.name}`
  const mcFieldId = `prov-mc-${entry.name}`

  const isCloud = entry.kind === 'cloud'
  // Local providers (llamacpp) are kind=='cloud' but get a URL field instead
  // of a key field. The flag is set by the server and threaded through here.
  const isLocalProvider = !!entry.isLocal
  const url = PROVIDER_URLS[entry.name] ?? '#'

  // Provider name: clickable link to its dashboard (no external-link glyph).
  // A separate `[≡]` button opens the models popover.
  const nameCol = `
    <div class="w-24 shrink-0 flex items-center gap-1">
      <a href="${url}" target="_blank" rel="noopener noreferrer"
         class="font-medium text-text-strong hover:text-accent-hover hover:underline truncate"
         title="Open ${entry.name} dashboard in a new tab">${entry.name}</a>
      ${readOnly ? '' : `<button class="prov-models-btn text-text-muted hover:text-text shrink-0"
              title="Show available models">≡</button>`}
    </div>
  `

  // Key field (cloud only). It holds no part of a stored key: empty, with
  // "key set" as its placeholder when there is one; pasting a key and
  // tabbing out saves it. Fixed width so columns align.
  //
  // For Ollama: no key; the same slot is used for the Settings button that
  // toggles the expanded settings panel below the row. Width matches so
  // columns across rows stay aligned.
  //
  // Read-only: only whether a key is set.
  const keyField = readOnly ? `
    <span class="w-24 shrink-0 text-[11px] text-text-muted">${isCloud && !isLocalProvider ? (entry.hasKey ? 'key set' : 'no key') : ''}</span>
  ` : isLocalProvider ? `
    <input id="${urlFieldId}" type="text"
           value="${(entry.baseUrl ?? '').replace(/"/g, '&quot;')}"
           data-original="${(entry.baseUrl ?? '').replace(/"/g, '&quot;')}"
           placeholder="http://localhost:8080"
           class="w-44 shrink-0 px-2 py-0.5 border rounded font-mono text-[11px]"
           title="llama.cpp server URL — blank = profile default">
  ` : isCloud ? `
    <input id="${keyFieldId}" type="text"
           value=""
           placeholder="${entry.hasKey ? 'key set' : 'paste key'}"
           class="w-24 shrink-0 px-2 py-0.5 border rounded font-mono text-[11px]"
           ${locked ? 'disabled title="Key comes from environment variable"' : ''}>
  ` : `
    <button class="ollama-settings-btn w-24 shrink-0 text-[11px] px-2 py-0.5 bg-border hover:bg-border-strong text-text rounded">⚙ Settings</button>
  `

  const maxField = readOnly ? `
    <span class="text-text-subtle shrink-0">max ${entry.maxConcurrent ?? '–'}</span>
  ` : `
    <label class="text-text-subtle flex items-center gap-0.5 shrink-0">max
      <input id="${mcFieldId}" type="number" min="1" max="100"
             value="${entry.maxConcurrent ?? ''}"
             data-original="${entry.maxConcurrent ?? ''}"
             class="w-9 px-1 py-0.5 border rounded">
    </label>
  `

  // Test button — cloud providers test their key; Ollama pings its URL.
  const actionButtons = readOnly ? '' : `
    <button class="prov-test text-[11px] px-2 py-0.5 bg-success hover:bg-success-hover text-white rounded shrink-0">Test</button>
  `

  const arrows = readOnly ? '' : `
    <div class="flex items-center gap-1.5 shrink-0 ml-auto">
      <button class="prov-up text-text-muted hover:text-text disabled:opacity-20 disabled:cursor-not-allowed"
              ${position.isFirst || orderLocked ? 'disabled' : ''} title="Move up">▲</button>
      <button class="prov-down text-text-muted hover:text-text disabled:opacity-20 disabled:cursor-not-allowed"
              ${position.isLast || orderLocked ? 'disabled' : ''} title="Move down">▼</button>
    </div>
  `

  row.innerHTML = `
    ${availabilityButton(entry.availability, readOnly)}
    ${nameCol}
    ${keyField}
    ${maxField}
    ${actionButtons}
    ${arrows}
  `
  return row
}

// Renders a small failures section under a provider row when the provider
// has any persisted failures. Collapsed by default; click the header to
// toggle. Shown inline with the provider so the user doesn't need to
// hunt for which provider caused which message.
export const renderFailuresSection = (entry: ProviderStatusEntry): HTMLElement | null => {
  const failures = entry.recentFailures
  if (!failures || failures.length === 0) return null
  const wrap = document.createElement('div')
  wrap.className = 'pl-6 pr-2 pb-1 text-[11px]'
  wrap.dataset.failuresFor = entry.name
  const head = document.createElement('button')
  head.className = 'text-text-muted hover:text-text underline-offset-2 hover:underline'
  head.textContent = `▸ Recent failures (${failures.length})`
  const body = document.createElement('div')
  body.className = 'hidden mt-1 border-l-2 border-border pl-2 space-y-0.5 max-h-48 overflow-y-auto'
  for (const f of failures) {
    const row = document.createElement('div')
    row.className = 'text-text-subtle'
    // Build via DOM — f.model and f.reason come from upstream provider
    // errors and could contain raw HTML if a provider echoes back the
    // request URL or a stack trace. textContent neutralises every slot.
    const whenSpan = document.createElement('span')
    whenSpan.className = 'text-text-muted'
    whenSpan.textContent = new Date(f.when).toLocaleTimeString()
    const codeSpan = document.createElement('span')
    codeSpan.className = 'text-warning'
    codeSpan.textContent = `[${f.code}]`
    row.appendChild(whenSpan)
    row.appendChild(document.createTextNode(' '))
    row.appendChild(codeSpan)
    if (f.model) row.appendChild(document.createTextNode(` · ${f.model}`))
    row.appendChild(document.createTextNode(` — ${f.reason || f.code}`))
    body.appendChild(row)
  }
  head.addEventListener('click', () => {
    const open = !body.classList.contains('hidden')
    body.classList.toggle('hidden', open)
    head.textContent = `${open ? '▸' : '▾'} Recent failures (${failures.length})`
  })
  wrap.appendChild(head)
  wrap.appendChild(body)
  return wrap
}
