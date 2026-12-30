<script lang="ts">
  import { untrack } from 'svelte'
  import { type Address, type Views, insideIn, writeAddress } from './address.ts'
  import type { conversationsAt } from './conversations.ts'
  import type { Messages } from './messages.ts'
  import Guide from './Guide.svelte'
  import OneScenario from './OneScenario.svelte'
  import OneSession from './OneSession.svelte'
  import ScenarioList from './ScenarioList.svelte'
  import Wordmark from '../../ui/Wordmark.svelte'

  const { messages, conversations, hearsAway, address, views, norway, showsInside, guide, lettingIn, ask }: {
    readonly messages: Messages; readonly address: Address
    /** Where the assistant is asked, also where nobody answers there. */
    readonly conversations: ReturnType<typeof conversationsAt>
    /** Is told what to say while the server is away, and undefined when it is there again. */
    readonly hearsAway: (hear: (words: string | undefined) => void) => void
    readonly views: Views
    /** Where another site shows a session in 3D. Undefined: that site may not come here, and nothing is offered. */
    readonly norway: string | undefined
    /** Whether this page can give a frame of that site a proof of the same person: the picture from inside a vehicle is shown only so. */
    readonly showsInside: boolean
    /** Where the guide lies, and where an agent is let in. */
    readonly guide: string; readonly lettingIn: string
    /** Asks the server as this visitor. */
    readonly ask: (address: string, how?: RequestInit) => Promise<Response>
  } = $props()
  const { session, scenario } = $derived(address)
  let called = $state<string>(), away = $state<string>()
  // Before the first look, which is sent as soon as a part of the page is drawn.
  untrack(() => hearsAway)(words => { away = words })
</script>

<svelte:head><title>{called === undefined ? '' : `${called} · `}{address.guide ? 'The guide' : 'Scenarios'} · Leitbild.ai</title></svelte:head>
<div class="page" class:whole={session !== undefined}>
  <header>
    <Wordmark href="/" tone="dark" compact label="Leitbild.ai home" />
    <nav aria-label="This site"><a href={writeAddress({})} aria-current={address.guide || session !== undefined || scenario !== undefined ? undefined : 'page'}>Scenarios</a> <a href={writeAddress({ guide: true })} aria-current={address.guide ? 'page' : undefined}>Guide</a></nav>
    {#if called !== undefined}<strong title={called}>{called}</strong>{/if}
    {#if away !== undefined}<p role="alert">{away}</p>{/if}
  </header>
  {#if session !== undefined}<OneSession {messages} {conversations} {session} wants={address.role} view={address.view ?? views.ordinary} {views} {norway} pictures={showsInside ? norway : undefined} opens={insideIn(address)} opensAsk={address.ask === true} named={name => { called = name }} />
  {:else if scenario !== undefined}<OneScenario {messages} {scenario} view={address.view} named={name => { called = name }} />
  {:else if address.guide}<Guide {guide} {lettingIn} {ask} />
  {:else}<ScenarioList {messages} />{/if}
</div>

<style>
  .page { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 100dvh; } .whole { height: 100dvh; }
  header { display: flex; align-items: center; gap: 20px; min-width: 0; min-height: 48px; padding: 0 16px; background: var(--lb-brand-900); color: var(--lb-on-dark); }
  nav { display: flex; gap: 4px; } nav a { padding: 6px 10px; border-radius: 6px; color: inherit; text-decoration: none; } nav a:hover, nav a[aria-current] { background: var(--lb-brand-700); } nav a:focus-visible { outline-color: var(--lb-focus-on-dark); }
  strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
</style>
