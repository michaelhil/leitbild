<script lang="ts">
  import { untrack } from 'svelte'
  import { type Address, type Views, insideIn, writeAddress } from './address.ts'
  import type { conversationsAt } from './conversations.ts'
  import type { Messages } from './messages.ts'
  import { type Holds, type Me, goesOnLater, looksAtMe } from './account.ts'
  import Account from './Account.svelte'
  import AllLimits from './AllLimits.svelte'
  import AllOfYours from './AllOfYours.svelte'
  import Guide from './Guide.svelte'
  import OneGroup from './OneGroup.svelte'
  import OneScenario from './OneScenario.svelte'
  import OneSession from './OneSession.svelte'
  import Privacy from './Privacy.svelte'
  import ScenarioList from './ScenarioList.svelte'
  import YourMenu from './YourMenu.svelte'
  import Wordmark from '../../ui/Wordmark.svelte'

  const { messages, conversations, hearsAway, address, views, norway, showsInside, guide, lettingIn, tools, ask, ais, holds, isSignedOut, tellsOthers }: {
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
    /** Where AIs are asked in, also where there are none; and what this tab holds. */
    readonly ais: string; readonly holds: Holds
    /** Until now somebody was signed in in this browser. And: every other page of this site here is told that somebody else is. */
    readonly isSignedOut: boolean; readonly tellsOthers: () => void
  } = $props()
  const { session, scenario, group } = $derived(address)
  /** What this address shows, and what the tab of the browser says of it. */
  const at = $derived(session !== undefined ? 'session' : scenario !== undefined ? 'scenario' : group !== undefined ? 'group' : address.mine ? 'mine' : address.limits ? 'limits' : address.everything ? 'everything' : address.account ? 'account' : address.privacy ? 'privacy' : address.guide ? 'guide' : 'list')
  const TITLES = { session: 'Scenarios', scenario: 'Scenarios', group: 'A group', list: 'Scenarios', mine: 'All of yours', limits: 'All limits', everything: 'Everything on this server', account: 'Your account', privacy: 'What this site keeps', guide: 'The guide' }
  let called = $state<string>(), away = $state<string>(), who = $state.raw<Me>(), saysOut = $state(untrack(() => isSignedOut))
  /** Where this browser says who it is. A page that holds its proof itself, in a frame of another site, has no account. */
  const me = $derived(showsInside ? `${lettingIn}/me` : undefined), canSignIn = $derived(who?.['signed in'] !== undefined)
  /** Whoever signs in goes on where they were. */
  const keepsPlace = (): void => { if (at === 'session' || at === 'scenario' || at === 'group' || at === 'list') goesOnLater(holds, location.search, location.hash) }
  const looksAnew = async (): Promise<void> => { if (me !== undefined) who = await looksAtMe(ask, me) }
  untrack(() => void looksAnew())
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
    {#if who?.['signed in']}<YourMenu {messages} called={who.called || 'Your account'} looksAfter={who.administers !== undefined} isHere={at === 'account'} leaves={keepsPlace} />
    {:else if canSignIn}<a class="who" href={writeAddress({ account: true })} aria-current={at === 'account' ? 'page' : undefined} onclick={keepsPlace}>Sign in</a>{/if}
  </header>
  {#if saysOut}<p class="out" role="status">You were signed out in this browser. What is yours is there again when you sign in. <button type="button" onclick={() => { saysOut = false }}>Close</button></p>{/if}
  {#if session !== undefined}<OneSession {messages} {conversations} {session} wants={address.role} view={address.view ?? views.ordinary} {views} {norway} pictures={showsInside ? norway : undefined} opens={insideIn(address)} opensAsk={address.ask === true} {me} isSignedIn={who?.['signed in'] === true} {holds} named={name => { called = name }} />
  {:else if scenario !== undefined}<OneScenario {messages} {scenario} isSignedIn={who?.['signed in'] === true} view={address.view} named={name => { called = name }} />
  {:else if group !== undefined}<OneGroup {messages} {group} {canSignIn} isSignedIn={who?.['signed in'] === true} leaves={keepsPlace} named={name => { called = name }} />
  {:else if at === 'mine'}<AllOfYours {messages} saysSignIn={who?.['signed in'] === false} out={showsInside && who !== undefined && who['signed in'] !== true ? `${lettingIn}/out` : undefined} />
  {:else if at === 'limits'}<AllLimits {messages} {lettingIn} {ask} setsThem={who?.administers === 'always'} withPasskeysAlone={who?.['accounts with a passkey alone']} />
  {:else if at === 'everything'}<AllOfYours {messages} out={undefined} looksAfter={{ endsForGood: who?.administers !== 'for a time' }} />
  {:else if at === 'account'}<Account asks={{ messages, conversations, ask, ais, lettingIn }} me={who} {holds} {looksAnew} {tellsOthers} />
  {:else if at === 'privacy'}<Privacy me={who} />
  {:else if at === 'guide'}<Guide {guide} {lettingIn} {tools} {ask} />
  {:else}<ScenarioList {messages} />{/if}
  <!-- A session has the whole height of the window. -->
  {#if session === undefined}<footer>{#if who?.administers !== undefined}<a href={writeAddress({ everything: true })} aria-current={at === 'everything' ? 'page' : undefined}>Everything on this server</a>{' · '}{/if}<a href={writeAddress({ limits: true })} aria-current={at === 'limits' ? 'page' : undefined}>All limits of this server</a>{#if canSignIn || who?.responsible !== undefined}{' · '}<a href={writeAddress({ privacy: true })} aria-current={at === 'privacy' ? 'page' : undefined}>What this site keeps</a>{/if}</footer>{/if}
</div>

<style>
  .page { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; min-height: 100dvh; } .whole { grid-template-rows: auto minmax(0, 1fr); height: 100dvh; } .page:has(> .out) { grid-template-rows: auto auto minmax(0, 1fr) auto; } .whole:has(> .out) { grid-template-rows: auto auto minmax(0, 1fr); }
  .out { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 8px 16px; background: var(--lb-accent-100); } .out button { min-height: 28px; padding: 2px 10px; }
  .who { flex: none; overflow: hidden; max-width: 14em; margin-left: auto; padding: 6px 10px; border-radius: 6px; color: inherit; text-overflow: ellipsis; white-space: nowrap; } .who:hover, .who[aria-current] { background: var(--lb-brand-700); } .who:focus-visible { outline-color: var(--lb-focus-on-dark); }
  footer { padding: 12px 16px; border-top: 1px solid var(--lb-line); font-size: 13px; text-align: center; }
  header { display: flex; align-items: center; gap: 20px; min-width: 0; min-height: 48px; padding: 0 16px; background: var(--lb-brand-900); color: var(--lb-on-dark); }
  nav { display: flex; gap: 4px; } nav a { padding: 6px 10px; border-radius: 6px; color: inherit; text-decoration: none; } nav a:hover, nav a[aria-current] { background: var(--lb-brand-700); } nav a:focus-visible { outline-color: var(--lb-focus-on-dark); }
  strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  @media (max-width: 480px) { header { gap: 8px; padding: 0 10px; } nav { gap: 0; } nav a { padding: 6px 7px; } }
</style>
