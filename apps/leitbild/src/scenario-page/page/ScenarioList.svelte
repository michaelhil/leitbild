<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { type Messages, mineIn, saidBy } from './messages.ts'
  import { type Scenario, scenariosFrom } from './scenarios.ts'
  import WhatItIs from './WhatItIs.svelte'
  import YourSessions from './YourSessions.svelte'
  import YourKept from './YourKept.svelte'

  /** The front: what a scenario is, the sessions of this agent, what it kept, and every scenario to start. */
  const { messages }: { readonly messages: Messages } = $props()
  let scenarios = $state.raw<readonly Scenario[]>(), mine = $state.raw<Answer>(), said = $state.raw<Answer>(), wrong = $state<string>()
  const { sessions, kept } = $derived(mine === undefined ? { sessions: [], kept: [] } : mineIn(mine))
  const find = async (): Promise<void> => { mine = await messages.list({ do: 'look' }); if (!mine.done) wrong = saidBy(mine) }
  /** What was answered to a request of this page: it stays where the row it was about is gone. */
  const answered = async (answer: Answer): Promise<void> => { said = answer; await find() }
  $effect(() => {
    void find()
    void scenariosFrom(messages).then(found => { if ('done' in found) wrong = saidBy(found); else scenarios = found })
  })
</script>

<main>
  {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}
  {#if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}</p>{/if}
  <!-- Known only when the sessions are: until then nothing stands here that would jump away. -->
  {#if mine !== undefined}<WhatItIs first={sessions.length === 0 && kept.length === 0} />{/if}
  {#if sessions.length > 0}<YourSessions {messages} {sessions} {answered} />{/if}
  {#if kept.length > 0}<YourKept {messages} {kept} {answered} />{/if}
  <section aria-labelledby="scenarios">
    <h2 id="scenarios">Scenarios</h2>
    <p class="quiet">Open one to read what it is about, and to start it.</p>
    {#if scenarios === undefined}<p role="status">{wrong === undefined ? 'Looking …' : ''}</p>
    {:else}<ul>
      {#each scenarios as { name, label, means } (name)}
        <li><h3><a href={writeAddress({ scenario: name })}>{label}</a></h3><p>{means}</p></li>
      {:else}<li>There are none.</li>{/each}
    </ul>{/if}
  </section>
</main>

<style>
  main { display: grid; align-content: start; gap: 32px; width: 100%; max-width: 1280px; margin: 0 auto; padding: 28px 16px 48px; } section { display: grid; gap: 10px; }
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 14px; margin-top: 8px; }
  li { position: relative; display: grid; grid-template-rows: auto 1fr; gap: 8px; padding: 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); } li:hover { border-color: var(--lb-accent); }
  li p { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; align-self: start; font-size: 14px; }
  h3 a { color: inherit; text-decoration: none; } h3 a::after { content: ''; position: absolute; inset: 0; border-radius: 12px; } h3 a:focus-visible { outline: 0; } h3 a:focus-visible::after { outline: 2px solid var(--lb-focus); }
</style>
