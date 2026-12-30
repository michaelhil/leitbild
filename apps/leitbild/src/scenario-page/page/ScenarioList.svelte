<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { type Messages, mineIn, saidBy } from './messages.ts'
  import { pictureOf } from './pictures.ts'
  import { type Scenario, scenariosFrom, tagsIn } from './scenarios.ts'
  import WhatItIs from './WhatItIs.svelte'
  import YourSessions from './YourSessions.svelte'
  import YourKept from './YourKept.svelte'

  /** The front: what a scenario is, the sessions of this agent, what it kept, and every scenario to start. */
  const { messages }: { readonly messages: Messages } = $props()
  let scenarios = $state.raw<readonly Scenario[]>(), mine = $state.raw<Answer>(), said = $state.raw<Answer>(), wrong = $state<string>(), chosen = $state<string>()
  const tags = $derived(tagsIn(scenarios ?? [])), shown = $derived((scenarios ?? []).filter(one => chosen === undefined || one.tags.includes(chosen)))
  const { sessions, kept } = $derived(mine === undefined ? { sessions: [], kept: [] } : mineIn(mine))
  const find = async (): Promise<void> => { mine = await messages.list({ do: 'look' }); if (!mine.done) wrong = saidBy(mine) }
  /** One that runs comes to rest by itself, and no look tells that: so while one runs its list is asked for again, as long as somebody sees it. */
  const LIST_AGAIN = 5_000
  let isAsked = false
  $effect(() => {
    const every = setInterval(() => {
      if (isAsked || document.hidden || !sessions.some(each => each.is === 'running')) return
      isAsked = true
      void messages.list({ do: 'look' }).then(answer => { if (answer.done) mine = answer }).finally(() => { isAsked = false })
    }, LIST_AGAIN)
    return () => clearInterval(every)
  })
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
    {:else}
    {#if tags.length > 1}<div class="tags" role="group" aria-label="What it is about">
      <button type="button" aria-pressed={chosen === undefined} onclick={() => { chosen = undefined }}>All</button>
      {#each tags as tag (tag)}<button type="button" aria-pressed={chosen === tag} onclick={() => { chosen = chosen === tag ? undefined : tag }}>{tag}</button>{/each}
    </div>{/if}
    <ul>
      {#each shown as { name, label, means, tags: about } (name)}
        {@const picture = pictureOf(name)}
        <li>{#if picture !== undefined}<img src={picture} alt="" width="640" height="360" loading="lazy" decoding="async" />{/if}
          <h3><a href={writeAddress({ scenario: name })}>{label}</a></h3><p>{means}</p>
          {#if about.length > 0}<p class="about">{about.join(' · ')}</p>{/if}</li>
      {:else}<li>There are none.</li>{/each}
    </ul>
    <p class="credit">Pictures: map and grid data © OpenStreetMap contributors (ODbL) and others. <a href="/wiki?path=data-credits.md">Credits</a></p>{/if}
  </section>
</main>

<style>
  main { display: grid; align-content: start; gap: 32px; width: 100%; max-width: 1280px; margin: 0 auto; padding: 28px 16px 48px; } section { display: grid; gap: 10px; }
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 14px; margin-top: 8px; }
  li { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); } li:hover { border-color: var(--lb-accent); }
  li p { display: -webkit-box; flex: none; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; font-size: 14px; } li .about { margin-top: auto; font-size: 12px; opacity: .75; }
  /* As wide as the card, over its padding. */
  img { display: block; width: calc(100% + 32px); height: auto; aspect-ratio: 16 / 9; margin: -16px -16px 4px; border-radius: 11px 11px 0 0; object-fit: cover; background: var(--lb-line); }
  .credit { font-size: 12px; opacity: .75; }
  .tags { display: flex; flex-wrap: wrap; gap: 6px; } .tags [aria-pressed='true'] { border-color: var(--lb-accent); font-weight: 600; }
  h3 a { color: inherit; text-decoration: none; } h3 a::after { content: ''; position: absolute; inset: 0; border-radius: 12px; } h3 a:focus-visible { outline: 0; } h3 a:focus-visible::after { outline: 2px solid var(--lb-focus); }
</style>
