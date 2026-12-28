<script lang="ts">
  import type { Held } from '@leitbild/view'
  import type { PanelGiven } from '../../panel.ts'
  import { type Offer, inside, offersOf, partOfIn, togetherWith } from '../shown.ts'

  /** Every shelf that the page sees, in one panel: what each offers, found by a word, and what is open, to be closed again. */
  const { visual, all, definitions, may, request }: PanelGiven = $props()
  const MANY = 12
  const shelves = $derived(togetherWith(visual, all, definitions))
  const offers = (shelf: Held): readonly Offer[] => offersOf(shelf, definitions)
  const named = (offer: Offer): string => offer.of.slice(offer.of.lastIndexOf('/') + 1)
  const plain = (of: string | undefined): string => String(of).replace(/#\d+$/, '')
  const openIn = (shelf: Held): readonly Held[] => inside(shelf, all)
  /** Opened or closed by hand; until then a shelf stands open while something of it is open. */
  let words = $state<Record<string, string>>({}), byHand = $state<Record<string, boolean>>({})
  const found = (shelf: Held): readonly Offer[] => { const word = (words[shelf.name] ?? '').trim().toLowerCase(); return word === '' ? offers(shelf) : offers(shelf).filter(({ label }) => label.toLowerCase().includes(word)) }
</script>

<h2>Displays and procedures</h2>
{#each shelves as shelf (shelf.name)}
  {@const open = openIn(shelf)}
  <details open={byHand[shelf.name] ?? open.length > 0} ontoggle={event => { byHand[shelf.name] = event.currentTarget.open }}>
    <summary>{partOfIn(shelf, all, definitions)} {shelf.parameters?.label} <span class="quiet">{offers(shelf).length}{open.length > 0 ? `, ${open.length} open` : ''}</span></summary>
    {#if open.length > 0}
      <ul>{#each open as one (one.name)}<li>{one.parameters?.label} {#if may(one.name, 'take out')}<button type="button" onclick={() => request(one.name, 'take out')}>Close</button>{/if}</li>{/each}</ul>
    {/if}
    {#if may(shelf.name, 'take in')}
      <label>Find <input type="search" bind:value={words[shelf.name]} /></label>
      <ul>
        {#each found(shelf).slice(0, MANY) as offer (offer.of)}
          {#if !open.some(one => plain(one.of) === offer.of)}<li><button type="button" onclick={() => request(shelf.name, 'take in', { name: named(offer), of: offer.of })}>{offer.label}</button></li>{/if}
        {/each}
      </ul>
      {#if found(shelf).length > MANY}<p class="quiet">{found(shelf).length - MANY} more: write a word of the name.</p>{/if}
    {/if}
  </details>
{/each}

<style>
  h2 { font-size: 16px; } p { margin: 0; } details { gap: 6px; } button { max-width: 100%; white-space: normal; text-align: left; } input { max-width: 100%; } summary { cursor: pointer; } ul { margin: 0 0 6px; padding: 0; list-style: none; display: grid; gap: 4px; }
</style>
