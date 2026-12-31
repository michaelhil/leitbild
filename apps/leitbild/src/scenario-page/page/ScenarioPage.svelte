<script lang="ts">
  import { untrack } from 'svelte'
  import { type Address, type Views, insideIn, writeAddress } from './address.ts'
  import type { conversationsAt } from './conversations.ts'
  import type { Messages } from './messages.ts'
  import AllLimits from './AllLimits.svelte'
  import AllOfYours from './AllOfYours.svelte'
  import Guide from './Guide.svelte'
  import OneScenario from './OneScenario.svelte'
  import OneSession from './OneSession.svelte'
  import ScenarioList from './ScenarioList.svelte'
  import Wordmark from '../../ui/Wordmark.svelte'

  const { messages, conversations, hearsAway, address, views, norway, showsInside, guide, lettingIn, tools, ask }: {
    readonly messages: Messages; readonly address: Address
    /** Where the assistant is asked, also where nobody answers there. */
    readonly conversations: ReturnType<typeof conversationsAt>
    /** Is told what to say while the server is away, and undefined when it is there again. */
    readonly hearsAway: (hear: (words: string | undefined) => void) => void
    readonly views: Views
    /** Where another site shows a session in 3D. Undefined: that site may not come here, and nothing is offered. */
    readonly norway: string | undefined
    /** Where an AI's program finds the messages as tools; undefined: not on this server. */
    readonly tools: string | undefined
    /** Whether this page can give a frame of that site a proof of the same person: the picture from inside a vehicle is shown only so. */
    readonly showsInside: boolean
    /** Where the guide lies, and where an agent is let in. */
    readonly guide: string; readonly lettingIn: string
    /** Asks the server as this visitor. */
    readonly ask: (address: string, how?: RequestInit) => Promise<Response>
  } = $props()
  const { session, scenario } = $derived(address)
  /** What this address shows, and what the tab of the browser says of it. */
  const at = $derived(session !== undefined ? 'session' : scenario !== undefined ? 'scenario' : address.mine ? 'mine' : address.limits ? 'limits' : address.guide ? 'guide' : 'list')
  const TITLES = { session: 'Scenarios', scenario: 'Scenarios', list: 'Scenarios', mine: 'All of yours', limits: 'All limits', guide: 'The guide' }
  let called = $state<string>(), away = $state<string>()
  // Before the first look, which is sent as soon as a part of the page is drawn.
  untrack(() => hearsAway)(words => { away = words })
</script>

<svelte:head><title>{called === undefined ? '' : `${called} · `}{TITLES[at]} · Leitbild.ai</title></svelte:head>
<div class="page" class:whole={session !== undefined}>
  <header>
    <Wordmark href="/" tone="dark" compact label="Leitbild.ai home" />
    <nav aria-label="This site"><a href={writeAddress({})} aria-current={at === 'list' ? 'page' : undefined}>Scenarios</a> <a href={writeAddress({ mine: true })} aria-current={at === 'mine' ? 'page' : undefined}>Yours</a> <a href={writeAddress({ guide: true })} aria-current={at === 'guide' ? 'page' : undefined}>Guide</a></nav>
    {#if called !== undefined}<strong title={called}>{called}</strong>{/if}
    {#if away !== undefined}<p role="alert">{away}</p>{/if}
  </header>
  {#if session !== undefined}<OneSession {messages} {conversations} {session} wants={address.role} view={address.view ?? views.ordinary} {views} {norway} pictures={showsInside ? norway : undefined} opens={insideIn(address)} opensAsk={address.ask === true} me={showsInside ? `${lettingIn}/me` : undefined} named={name => { called = name }} />
  {:else if scenario !== undefined}<OneScenario {messages} {scenario} view={address.view} named={name => { called = name }} />
  {:else if at === 'mine'}<AllOfYours {messages} />
  {:else if at === 'limits'}<AllLimits {messages} {lettingIn} {ask} />
  {:else if at === 'guide'}<Guide {guide} {lettingIn} {tools} {ask} />
  {:else}<ScenarioList {messages} />{/if}
  <!-- A session has the whole height of the window. -->
  {#if session === undefined}<footer><a href={writeAddress({ limits: true })} aria-current={at === 'limits' ? 'page' : undefined}>All limits of this server</a></footer>{/if}
</div>

<style>
  .page { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; min-height: 100dvh; } .whole { grid-template-rows: auto minmax(0, 1fr); height: 100dvh; }
  footer { padding: 12px 16px; border-top: 1px solid var(--lb-line); font-size: 13px; text-align: center; }
  header { display: flex; align-items: center; gap: 20px; min-width: 0; min-height: 48px; padding: 0 16px; background: var(--lb-brand-900); color: var(--lb-on-dark); }
  nav { display: flex; gap: 4px; } nav a { padding: 6px 10px; border-radius: 6px; color: inherit; text-decoration: none; } nav a:hover, nav a[aria-current] { background: var(--lb-brand-700); } nav a:focus-visible { outline-color: var(--lb-focus-on-dark); }
  strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  @media (max-width: 480px) { header { gap: 8px; padding: 0 10px; } nav { gap: 0; } nav a { padding: 6px 7px; } }
</style>
