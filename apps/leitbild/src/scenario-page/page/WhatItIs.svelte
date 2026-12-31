<script lang="ts">
  import { writeAddress } from './address.ts'

  /** What a scenario is, and what to do first: whole for a person who has no session yet, and folded for one who has. */
  const { first }: { readonly first: boolean } = $props()
</script>

{#snippet steps()}
  <p>A scenario is a place with something going on in it: a ferry that crosses a fjord, a power grid, a fire and those who are sent to it. Its engines compute what happens as time passes. What you start is a session of it: your own, until you send somebody its link.</p>
  <ol>
    <li><b>Choose a scenario</b> below. Its page says what it is about and which roles it has.</li>
    <li><b>Start it from a role.</b> A role says what you see in it and what you may request there.</li>
    <li><b>Let time pass.</b> Set the speed at the top. Click what is on the map to see its data, and request what its card offers. Where the scenario has a guide, it stands beside the map.</li>
  </ol>
  <p>You may leave at any time: the sessions you used last stand on this page when you come back, and <a href={writeAddress({ mine: true })}>all of yours</a> on a page of their own. In some scenarios an AI can take a role beside you: <a href={writeAddress({ guide: true })}>let it in from the guide</a>.</p>
{/snippet}

{#if first}
  <section class="first" aria-labelledby="what"><h1 id="what">Start a scenario and take a part in it</h1>{@render steps()}</section>
{:else}
  <details><summary>What a scenario is, and how to start one</summary><div>{@render steps()}</div></details>
{/if}

<style>
  .first, div { display: grid; gap: 14px; max-width: 760px; } div { margin-top: 12px; } summary { cursor: pointer; color: var(--lb-accent); }
  ol { display: grid; gap: 8px; padding-left: 1.4em; }
</style>
