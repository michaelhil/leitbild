<script lang="ts">
  import type { Answer, ListedLimit } from '@leitbild/scenario'
  import { byWhom, limitsOfHost, valueInWords } from './limits.ts'
  import { type Messages, listIn } from './messages.ts'
  import Said from './Said.svelte'

  /** Every limit, with what it is for, what it is now, and who can change it. */
  const { messages, lettingIn, ask }: { readonly messages: Messages; readonly lettingIn: string; readonly ask: (address: string, how?: RequestInit) => Promise<Response> } = $props()
  let ofSessions = $state.raw<Answer>(), ofHost = $state.raw<Answer>()
  const came = $derived([ofSessions, ofHost].filter(answer => answer !== undefined)), all = $derived(byWhom(came.flatMap(answer => listIn<ListedLimit>(answer))))
  // Each is shown as it comes: where one does not answer, the other still does.
  $effect(() => {
    void messages.list({ do: 'look', all: 'limits' }).then(answer => { ofSessions = answer })
    void limitsOfHost(ask, lettingIn).then(answer => { ofHost = answer })
  })
</script>

<main>
  <h1>All limits</h1>
  <p>Many people share this server, and its room has an end. Here stand its limits, each with what it is for, what it is now and who can change it. Where one stands in your way, tell whoever runs the server.</p>
  {#each came as answer, at (at)}{#if !answer.done}<p class="wrong" role="alert"><Said {answer} /></p>{/if}{/each}
  {#if came.length < 2}<p role="status">Looking …</p>{/if}
  {#if all.length > 0}
    <table>
      <thead><tr><th scope="col">What it is for</th><th scope="col">What it is now</th><th scope="col">Its name</th></tr></thead>
      {#each all as { title, means, limits } (title)}
        <tbody>
          <tr class="who"><th scope="rowgroup" colspan="3">{title} <span class="quiet">{means}</span></th></tr>
          {#each limits as limit, at (at)}<tr><th scope="row">{limit.means}</th><td class:off={limit.is === 'off'}>{valueInWords(limit)}</td><td class="quiet">{limit.name}</td></tr>{/each}
        </tbody>
      {/each}
    </table>
  {/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 960px; margin: 0 auto; padding: 32px 16px 48px; }
  table { width: 100%; border-collapse: collapse; border: 1px solid var(--lb-line); background: var(--lb-surface); } th, td { padding: 8px 12px; border-top: 1px solid var(--lb-line); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  tbody th { font-weight: 400; } td { min-width: 7em; } td.quiet { font-size: 13px; } .off { font-style: italic; }
  .who th { padding-top: 24px; font-weight: 600; } .who span { display: block; font-weight: 400; font-size: 14px; }
</style>
