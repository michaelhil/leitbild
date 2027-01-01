<script lang="ts">
  import type { Answer, ListedOwn } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { type Messages, listIn, mineIn } from './messages.ts'
  import { pictureOf } from './pictures.ts'
  import Said from './Said.svelte'
  import { type Scenario, scenariosFrom, tagsIn } from './scenarios.ts'
  import WhatItIs from './WhatItIs.svelte'
  import YourSessions from './YourSessions.svelte'
  import YourKept from './YourKept.svelte'
  import { isSession, newest } from './yours.ts'

  /** The front: what a scenario is, what this person used last, to go on with, and every scenario to start. All that is their own has a page of its own, and there alone it is
   *  cleared away: this page is not a second list of the same. */
  const { messages }: { readonly messages: Messages } = $props()
  let scenarios = $state.raw<readonly Scenario[]>(), own = $state.raw<readonly ListedOwn[]>(), wrong = $state.raw<Answer>(), chosen = $state<string>()
  const tags = $derived(tagsIn(scenarios ?? [])), shown = $derived((scenarios ?? []).filter(one => chosen === undefined || one.tags.includes(chosen)))
  /** So many sessions stand here, and so many that were kept. */
  const FEW = 3
  const sessions = $derived(newest((own ?? []).filter(isSession), FEW)), kept = $derived(newest((own ?? []).filter(one => !isSession(one)), FEW))
  const find = async (): Promise<void> => { const answer = await messages.list({ do: 'look', all: 'mine' }); if (answer.done) own = listIn<ListedOwn>(answer); else wrong = answer }
  /** One that runs comes to rest by itself, and no look tells that: so while one runs it is asked for again, as long as somebody sees it. That is asked with the look that
   *  reads nothing from the disk; the other one only follows when one rests or is gone. */
  const LIST_AGAIN = 5_000
  let isAsked = false
  $effect(() => {
    const every = setInterval(() => {
      if (isAsked || document.hidden || !sessions.some(each => each.is === 'running')) return
      isAsked = true
      void messages.list({ do: 'look' }).then(answer => {
        const run = new Set(mineIn(answer).sessions.filter(each => each.is === 'running').map(each => each.name))
        return answer.done && sessions.some(each => each.is === 'running' && !run.has(each.name)) ? find() : undefined
      }).finally(() => { isAsked = false })
    }, LIST_AGAIN)
    return () => clearInterval(every)
  })
  $effect(() => {
    void find()
    void scenariosFrom(messages).then(found => { if ('done' in found) wrong = found; else scenarios = found })
  })
</script>

<main>
  {#if wrong !== undefined}<p class="wrong" role="alert"><Said answer={wrong} /></p>{/if}
  <!-- Known only when the sessions are: until then nothing stands here that would jump away. -->
  {#if own !== undefined}<WhatItIs first={own.length === 0} />{/if}
  {#if sessions.length > 0}<YourSessions {messages} {sessions} />{/if}
  {#if kept.length > 0}<YourKept {kept} />{/if}
  {#if own !== undefined && own.length > 0}<p><a href={writeAddress({ mine: true })}>All of yours ({own.length})</a> <span class="quiet">with their size, to clear away what you no longer need and to bring back what lies in the bin</span></p>{/if}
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
