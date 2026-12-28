<script lang="ts">
  import { unitNowHeading, type LfrProjection } from '../../../engines/lead-plant/laws/model.ts'

  // The list "The unit now" in the reactor's card. What there is to look at stands open: a safety function that is not
  // fulfilled opens this card, and the reason is one of these lines. Only what is as it should be is folded. The card
  // shows it under its controls, so a line that comes or goes moves none of them.
  const { projection, facts }: { readonly projection: LfrProjection; readonly facts: NonNullable<LfrProjection['facts']> } = $props()
  const look = $derived(facts.filter(({ good }) => !good))
  const fine = $derived(facts.filter(({ good }) => good))
</script>

{#if look.length > 0}
  <section aria-label={unitNowHeading(projection)}>
    <p>{unitNowHeading(projection)}</p>
    <ol>{#each look as fact (fact.text)}<li class="strong"><span class="mark">Look</span>{fact.text}</li>{/each}</ol>
  </section>
{/if}
{#if fine.length > 0}
  <details>
    <summary>{look.length === 0 ? unitNowHeading(projection) : `As it should be: ${fine.length}`}</summary>
    <ol>{#each fine as fact (fact.text)}<li><span class="mark">OK</span>{fact.text}</li>{/each}</ol>
  </details>
{/if}

<style>
  p { margin: 0; font-size: 12px; font-weight: 600; color: var(--element-active-color); }
  ol { margin: 0; padding: 0; list-style: none; font-size: 12px; }
  li { display: flex; gap: 6px; padding: 3px 0; color: var(--element-neutral-color); overflow-wrap: anywhere; }
  .strong { font-weight: 600; color: var(--element-active-color); }
  .mark { flex: 0 0 44px; }
  summary { min-height: 24px; line-height: 24px; cursor: pointer; font-size: 12px; font-weight: 600; color: var(--element-active-color); }
</style>
